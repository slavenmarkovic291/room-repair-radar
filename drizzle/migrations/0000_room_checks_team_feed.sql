CREATE TABLE public.room_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.hotel_rooms(id) ON DELETE CASCADE,
  item text NOT NULL,
  status text NOT NULL,
  note text NOT NULL DEFAULT '',
  size text,
  checked_by uuid NOT NULL DEFAULT auth.uid(),
  checker_name text NOT NULL DEFAULT '',
  checked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_checks_room_idx ON public.room_checks(room_id, item, checked_at DESC);
GRANT SELECT, INSERT ON public.room_checks TO authenticated;
GRANT ALL ON public.room_checks TO service_role;
ALTER TABLE public.room_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read room checks" ON public.room_checks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff add own room checks" ON public.room_checks FOR INSERT TO authenticated WITH CHECK (checked_by = auth.uid());

CREATE TABLE public.team_feed (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  author_id uuid NOT NULL DEFAULT auth.uid(),
  author_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.team_feed TO authenticated;
GRANT ALL ON public.team_feed TO service_role;
ALTER TABLE public.team_feed ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read feed" ON public.team_feed FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff post own feed" ON public.team_feed FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());

CREATE OR REPLACE FUNCTION public.stamp_room_check() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.checked_by := auth.uid();
  NEW.checker_name := coalesce(public.dm_display_name(auth.uid()), 'Staff');
  IF NEW.checked_at IS NULL OR NEW.checked_at > now() + interval '5 minutes' OR NEW.checked_at < now() - interval '14 days' THEN NEW.checked_at := now(); END IF;
  NEW.created_at := now();
  IF length(NEW.item) NOT BETWEEN 1 AND 80 OR length(NEW.status) NOT BETWEEN 1 AND 40 OR length(NEW.note) > 500 THEN RAISE EXCEPTION 'Invalid check'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_room_check BEFORE INSERT ON public.room_checks FOR EACH ROW EXECUTE FUNCTION public.stamp_room_check();

CREATE OR REPLACE FUNCTION public.stamp_team_feed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.author_id := auth.uid();
  NEW.author_name := coalesce(public.dm_display_name(auth.uid()), 'Staff');
  NEW.created_at := now();
  NEW.body := btrim(NEW.body);
  IF length(NEW.body) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Message must be 1-2000 characters'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_team_feed BEFORE INSERT ON public.team_feed FOR EACH ROW EXECUTE FUNCTION public.stamp_team_feed();

ALTER PUBLICATION supabase_realtime ADD TABLE public.team_feed;