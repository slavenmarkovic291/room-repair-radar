CREATE TABLE public.recurring_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  location text NOT NULL DEFAULT '',
  interval_value integer NOT NULL,
  interval_unit text NOT NULL,
  next_due_date date NOT NULL,
  assigned_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  last_completed_at timestamptz,
  last_reminder_on date,
  created_by uuid,
  created_by_name text NOT NULL DEFAULT 'System',
  updated_by uuid,
  updated_by_name text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.recurring_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.recurring_tasks(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  completed_by uuid NOT NULL,
  completed_by_name text NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX recurring_tasks_due_idx ON public.recurring_tasks(active, next_due_date);
CREATE INDEX recurring_tasks_assignee_idx ON public.recurring_tasks(assigned_employee_id);
CREATE INDEX recurring_completions_task_idx ON public.recurring_completions(task_id, completed_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_tasks TO authenticated;
GRANT SELECT ON public.recurring_completions TO authenticated;
GRANT ALL ON public.recurring_tasks, public.recurring_completions TO service_role;
ALTER TABLE public.recurring_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read recurring tasks" ON public.recurring_tasks FOR SELECT TO authenticated USING (public.can_access_rooms());
CREATE POLICY "managers add recurring tasks" ON public.recurring_tasks FOR INSERT TO authenticated WITH CHECK (public.can_manage_inventory());
CREATE POLICY "managers edit recurring tasks" ON public.recurring_tasks FOR UPDATE TO authenticated USING (public.can_manage_inventory()) WITH CHECK (public.can_manage_inventory());
CREATE POLICY "managers delete recurring tasks" ON public.recurring_tasks FOR DELETE TO authenticated USING (public.can_manage_inventory());
CREATE POLICY "staff read recurring history" ON public.recurring_completions FOR SELECT TO authenticated USING (public.can_access_rooms());

CREATE OR REPLACE FUNCTION public.validate_recurring_task() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.title := btrim(NEW.title); NEW.category := btrim(NEW.category); NEW.location := btrim(NEW.location);
  IF length(NEW.title) NOT BETWEEN 1 AND 160 OR length(NEW.category) NOT BETWEEN 1 AND 80 OR length(NEW.location) > 160 THEN RAISE EXCEPTION 'Invalid recurring task details'; END IF;
  IF NEW.interval_value NOT BETWEEN 1 AND 365 OR NEW.interval_unit NOT IN ('days','weeks','months','years') THEN RAISE EXCEPTION 'Invalid recurring interval'; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid(); NEW.created_by_name := coalesce(public.dm_display_name(auth.uid()),'System'); NEW.created_at := now();
  END IF;
  NEW.updated_by := auth.uid(); NEW.updated_by_name := coalesce(public.dm_display_name(auth.uid()),'System'); NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER validate_recurring_task BEFORE INSERT OR UPDATE ON public.recurring_tasks FOR EACH ROW EXECUTE FUNCTION public.validate_recurring_task();

CREATE OR REPLACE FUNCTION public.complete_recurring_task(_id uuid, _note text DEFAULT '') RETURNS public.recurring_tasks
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.recurring_tasks; next_date date; allowed boolean;
BEGIN
  IF NOT public.can_access_rooms() THEN RAISE EXCEPTION 'Hotel staff access required'; END IF;
  IF length(_note) > 500 THEN RAISE EXCEPTION 'Note is too long'; END IF;
  SELECT * INTO t FROM public.recurring_tasks WHERE id=_id AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recurring task not found'; END IF;
  SELECT public.can_manage_inventory() OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id=t.assigned_employee_id AND e.user_id=auth.uid() AND e.active) INTO allowed;
  IF NOT allowed THEN RAISE EXCEPTION 'Only the assigned employee or a supervisor can complete this task'; END IF;
  next_date := CASE t.interval_unit
    WHEN 'days' THEN current_date + t.interval_value
    WHEN 'weeks' THEN current_date + t.interval_value * 7
    WHEN 'months' THEN (current_date + make_interval(months => t.interval_value))::date
    ELSE (current_date + make_interval(years => t.interval_value))::date END;
  INSERT INTO public.recurring_completions(task_id,note,completed_by,completed_by_name) VALUES (t.id,btrim(_note),auth.uid(),coalesce(public.dm_display_name(auth.uid()),'Staff'));
  UPDATE public.recurring_tasks SET next_due_date=next_date,last_completed_at=now(),last_reminder_on=NULL WHERE id=t.id;
  SELECT * INTO t FROM public.recurring_tasks WHERE id=_id;
  RETURN t;
END $$;
REVOKE ALL ON FUNCTION public.complete_recurring_task(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_recurring_task(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_recurring_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target_user uuid; s record;
BEGIN
  IF NEW.assigned_employee_id IS NULL OR NOT NEW.active THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND NEW.assigned_employee_id IS NOT DISTINCT FROM OLD.assigned_employee_id AND NEW.active IS NOT DISTINCT FROM OLD.active THEN RETURN NEW; END IF;
  SELECT e.user_id INTO target_user FROM public.employees e WHERE e.id=NEW.assigned_employee_id AND e.active AND e.user_id IS NOT NULL;
  IF target_user IS NULL OR target_user=auth.uid() THEN RETURN NEW; END IF;
  FOR s IN SELECT id FROM public.push_subscriptions WHERE user_id=target_user LOOP
    INSERT INTO public.notification_deliveries(event_key,kind,record_id,subscription_id) VALUES ('recurring-assignment:'||NEW.id||':'||NEW.updated_at,'recurring',NEW.id,s.id) ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Recurring assignment notification failed (%)',SQLSTATE; RETURN NEW;
END $$;
CREATE TRIGGER notify_recurring_assignment AFTER INSERT OR UPDATE OF assigned_employee_id,active ON public.recurring_tasks FOR EACH ROW EXECUTE FUNCTION public.notify_recurring_assignment();

CREATE OR REPLACE FUNCTION public.enqueue_due_recurring_notifications() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; s record; queued integer:=0;
BEGIN
  FOR t IN SELECT rt.id,e.user_id FROM public.recurring_tasks rt JOIN public.employees e ON e.id=rt.assigned_employee_id AND e.active AND e.user_id IS NOT NULL WHERE rt.active AND rt.next_due_date<=current_date AND rt.last_reminder_on IS DISTINCT FROM current_date LOOP
    FOR s IN SELECT id FROM public.push_subscriptions WHERE user_id=t.user_id LOOP
      INSERT INTO public.notification_deliveries(event_key,kind,record_id,subscription_id) VALUES ('recurring-due:'||t.id||':'||current_date,'recurring',t.id,s.id) ON CONFLICT DO NOTHING;
      queued:=queued+1;
    END LOOP;
    UPDATE public.recurring_tasks SET last_reminder_on=current_date WHERE id=t.id;
  END LOOP;
  RETURN queued;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_due_recurring_notifications() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_due_recurring_notifications() TO service_role;

INSERT INTO public.recurring_tasks(title,category,location,interval_value,interval_unit,next_due_date) VALUES
('HVAC filter change','HVAC','All HVAC areas',3,'months',current_date+7),
('Ice machine cleaning','Equipment','All ice machines',1,'months',current_date+7),
('Vehicle inspection','Vehicles','Hotel vehicles',1,'months',current_date+7),
('Equipment inventory','Inventory','Storage and rooms',6,'months',current_date+7),
('Consumables inventory','Inventory','Supply storage',1,'months',current_date+7),
('SDS folder update','Safety','SDS folders',6,'months',current_date+7),
('First-aid box check','Safety','All first-aid boxes',1,'months',current_date+7);

ALTER PUBLICATION supabase_realtime ADD TABLE public.recurring_tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.recurring_completions;