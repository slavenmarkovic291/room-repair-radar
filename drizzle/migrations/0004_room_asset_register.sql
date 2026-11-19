CREATE TABLE public.room_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 room_id uuid NOT NULL REFERENCES public.hotel_rooms(id),
 category text NOT NULL DEFAULT 'Other' CHECK(length(btrim(category)) BETWEEN 1 AND 80),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 160),
 brand text NOT NULL DEFAULT '' CHECK(length(brand)<=120),
 model text NOT NULL DEFAULT '' CHECK(length(model)<=120),
 serial_number text NOT NULL CHECK(length(btrim(serial_number)) BETWEEN 1 AND 160),
 status text NOT NULL DEFAULT 'working' CHECK(status IN ('working','defective','replaced','removed')),
 installed_on date,
 warranty_until date,
 note text NOT NULL DEFAULT '' CHECK(length(note)<=1000),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 created_by_name text NOT NULL DEFAULT '',
 updated_by uuid NOT NULL DEFAULT auth.uid(),
 updated_by_name text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_assets TO authenticated;
GRANT ALL ON public.room_assets TO service_role;
ALTER TABLE public.room_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read room assets" ON public.room_assets FOR SELECT TO authenticated USING(public.can_access_rooms());
CREATE POLICY "staff insert room assets" ON public.room_assets FOR INSERT TO authenticated WITH CHECK(public.can_access_rooms());
CREATE POLICY "staff update room assets" ON public.room_assets FOR UPDATE TO authenticated USING(public.can_access_rooms()) WITH CHECK(public.can_access_rooms());
CREATE POLICY "managers delete room assets" ON public.room_assets FOR DELETE TO authenticated USING(public.can_manage_inventory());
CREATE INDEX room_assets_room_idx ON public.room_assets(room_id);
CREATE OR REPLACE FUNCTION public.stamp_room_asset() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_access_rooms() THEN RAISE EXCEPTION 'Hotel staff access required'; END IF;
 NEW.name := btrim(NEW.name); NEW.serial_number := btrim(NEW.serial_number);
 IF TG_OP='INSERT' THEN
 NEW.created_by := auth.uid(); NEW.created_by_name := coalesce(public.dm_display_name(auth.uid()),'Staff'); NEW.created_at := now();
 ELSE
 NEW.created_by := OLD.created_by; NEW.created_by_name := OLD.created_by_name; NEW.created_at := OLD.created_at;
 END IF;
 NEW.updated_by := auth.uid(); NEW.updated_by_name := coalesce(public.dm_display_name(auth.uid()),'Staff'); NEW.updated_at := now();
 RETURN NEW;
END $$;
CREATE TRIGGER stamp_room_asset BEFORE INSERT OR UPDATE ON public.room_assets FOR EACH ROW EXECUTE FUNCTION public.stamp_room_asset();