ALTER TABLE public.inventory_items DROP CONSTRAINT inventory_items_category_check;
ALTER TABLE public.inventory_items ADD CONSTRAINT inventory_items_category_check CHECK (category IN ('consumables','tools','machinery','vehicles','keys'));
ALTER TABLE public.inventory_items ADD COLUMN current_holder_name text;
ALTER TABLE public.inventory_transactions DROP CONSTRAINT inventory_transactions_transaction_type_check;
ALTER TABLE public.inventory_transactions ADD CONSTRAINT inventory_transactions_transaction_type_check CHECK (transaction_type IN ('consume','restock','adjustment','tool_checkout','tool_checkin','service_logged','key_checkout','key_checkin'));

CREATE OR REPLACE FUNCTION public.process_inventory_transaction(
  _item_id uuid, _type text, _quantity integer DEFAULT 0, _room_id uuid DEFAULT NULL,
  _location text DEFAULT '', _request_id uuid DEFAULT NULL
) RETURNS public.inventory_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  it public.inventory_items;
  mgr boolean := public.can_manage_inventory();
  delta integer := coalesce(_quantity, 0);
  loc text := btrim(coalesce(_location, ''));
  me text := coalesce(public.dm_display_name(auth.uid()),'Staff');
BEGIN
  IF NOT public.can_access_rooms() THEN RAISE EXCEPTION 'Hotel staff access required'; END IF;
  SELECT * INTO it FROM public.inventory_items WHERE id = _item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF length(loc) > 200 THEN RAISE EXCEPTION 'Location too long'; END IF;
  IF _room_id IS NOT NULL AND loc = '' THEN SELECT 'Room ' || number INTO loc FROM public.hotel_rooms WHERE id = _room_id; END IF;

  IF _type = 'consume' THEN
    IF it.category <> 'consumables' THEN RAISE EXCEPTION 'Only consumables can be used'; END IF;
    IF delta >= 0 THEN RAISE EXCEPTION 'Quantity taken must be at least 1'; END IF;
    IF coalesce(loc,'') = '' THEN RAISE EXCEPTION 'Choose where the item is used'; END IF;
    IF it.quantity_in_stock + delta < 0 THEN RAISE EXCEPTION 'Only % in stock', it.quantity_in_stock; END IF;
    UPDATE public.inventory_items SET quantity_in_stock = quantity_in_stock + delta WHERE id = it.id RETURNING * INTO it;
  ELSIF _type IN ('tool_checkout','key_checkout') THEN
    IF it.category <> (CASE WHEN _type = 'tool_checkout' THEN 'tools' ELSE 'keys' END) THEN RAISE EXCEPTION 'Wrong item type for check-out'; END IF;
    IF it.assigned_to_user_id IS NOT NULL THEN RAISE EXCEPTION 'Already checked out by %', coalesce(it.current_holder_name,'someone'); END IF;
    delta := 0;
    UPDATE public.inventory_items SET assigned_to_user_id = auth.uid(), current_holder_name = me WHERE id = it.id RETURNING * INTO it;
  ELSIF _type IN ('tool_checkin','key_checkin') THEN
    IF it.category <> (CASE WHEN _type = 'tool_checkin' THEN 'tools' ELSE 'keys' END) THEN RAISE EXCEPTION 'Wrong item type for return'; END IF;
    IF it.assigned_to_user_id IS NULL THEN RAISE EXCEPTION 'Item is not checked out'; END IF;
    IF it.assigned_to_user_id <> auth.uid() AND NOT mgr THEN RAISE EXCEPTION 'Only the holder or a supervisor can return this'; END IF;
    delta := 0;
    UPDATE public.inventory_items SET assigned_to_user_id = NULL, current_holder_name = NULL WHERE id = it.id RETURNING * INTO it;
  ELSIF _type IN ('restock','adjustment','service_logged') THEN
    IF NOT mgr THEN RAISE EXCEPTION 'Supervisor access required'; END IF;
    IF _type = 'restock' THEN
      IF delta <= 0 THEN RAISE EXCEPTION 'Restock quantity must be at least 1'; END IF;
    ELSIF _type = 'adjustment' THEN
      IF it.quantity_in_stock + delta < 0 THEN RAISE EXCEPTION 'Stock cannot go below zero'; END IF;
    ELSE
      delta := 0;
    END IF;
    IF _type = 'service_logged' THEN
      UPDATE public.inventory_items SET last_service_date = current_date,
        next_service_date = CASE WHEN service_interval_days IS NULL THEN next_service_date ELSE current_date + service_interval_days END
      WHERE id = it.id RETURNING * INTO it;
    ELSE
      UPDATE public.inventory_items SET quantity_in_stock = quantity_in_stock + delta WHERE id = it.id RETURNING * INTO it;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown transaction type';
  END IF;

  INSERT INTO public.inventory_transactions(item_id,user_id,user_name,transaction_type,quantity_change,room_id,location_or_purpose,maintenance_request_id)
  VALUES (it.id, auth.uid(), me, _type, delta, _room_id, coalesce(loc,''), _request_id);
  RETURN it;
END $$;
REVOKE ALL ON FUNCTION public.process_inventory_transaction(uuid,text,integer,uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_inventory_transaction(uuid,text,integer,uuid,text,uuid) TO authenticated;

CREATE TABLE public.meter_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meter_type text NOT NULL CHECK (meter_type IN ('water','electricity','gas')),
  reading_value numeric(14,2) NOT NULL CHECK (reading_value >= 0),
  unit text NOT NULL CHECK (unit IN ('m3','kWh')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
  photo_proof text,
  recorded_by uuid NOT NULL DEFAULT auth.uid(),
  recorder_name text NOT NULL DEFAULT '',
  recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.meter_readings TO authenticated;
GRANT ALL ON public.meter_readings TO service_role;
ALTER TABLE public.meter_readings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read meters" ON public.meter_readings FOR SELECT TO authenticated USING (public.can_access_rooms());
CREATE POLICY "staff add meters" ON public.meter_readings FOR INSERT TO authenticated WITH CHECK (public.can_access_rooms());
CREATE POLICY "managers delete meters" ON public.meter_readings FOR DELETE TO authenticated USING (public.can_manage_inventory());

CREATE OR REPLACE FUNCTION public.stamp_meter_reading() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.recorded_by := auth.uid();
  NEW.recorder_name := coalesce(public.dm_display_name(auth.uid()),'Staff');
  NEW.recorded_at := now();
  NEW.unit := CASE WHEN NEW.meter_type = 'electricity' THEN 'kWh' ELSE 'm3' END;
  IF NEW.photo_proof IS NOT NULL AND NEW.photo_proof NOT LIKE auth.uid()::text || '/%' THEN RAISE EXCEPTION 'Invalid photo'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_meter_reading BEFORE INSERT ON public.meter_readings FOR EACH ROW EXECUTE FUNCTION public.stamp_meter_reading();

CREATE TABLE public.safety_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('extinguisher','emergency_light','fire_door','smoke_damper','other')),
  item_name text NOT NULL CHECK (length(btrim(item_name)) BETWEEN 1 AND 160),
  location text NOT NULL CHECK (length(btrim(location)) BETWEEN 1 AND 160),
  interval_months integer NOT NULL DEFAULT 12 CHECK (interval_months BETWEEN 1 AND 120),
  last_inspection_date date,
  next_due_date date,
  inspector_name text NOT NULL DEFAULT '' CHECK (length(inspector_name) <= 120),
  updated_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.safety_items TO authenticated;
GRANT ALL ON public.safety_items TO service_role;
ALTER TABLE public.safety_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read safety" ON public.safety_items FOR SELECT TO authenticated USING (public.can_access_rooms());
CREATE POLICY "staff add safety" ON public.safety_items FOR INSERT TO authenticated WITH CHECK (public.can_access_rooms());
CREATE POLICY "staff update safety" ON public.safety_items FOR UPDATE TO authenticated USING (public.can_access_rooms()) WITH CHECK (public.can_access_rooms());
CREATE POLICY "managers delete safety" ON public.safety_items FOR DELETE TO authenticated USING (public.can_manage_inventory());

CREATE OR REPLACE FUNCTION public.stamp_safety_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_by_name := coalesce(public.dm_display_name(auth.uid()),'Staff');
  NEW.updated_at := now();
  IF NEW.last_inspection_date IS NOT NULL AND NEW.last_inspection_date > current_date THEN RAISE EXCEPTION 'Inspection date cannot be in the future'; END IF;
  IF NEW.next_due_date IS NULL AND NEW.last_inspection_date IS NOT NULL THEN
    NEW.next_due_date := (NEW.last_inspection_date + make_interval(months => NEW.interval_months))::date;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_safety_item BEFORE INSERT OR UPDATE ON public.safety_items FOR EACH ROW EXECUTE FUNCTION public.stamp_safety_item();

CREATE POLICY "staff read meter photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'meter-photos' AND public.can_access_rooms());
CREATE POLICY "staff upload meter photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'meter-photos' AND public.can_access_rooms() AND (storage.foldername(name))[1] = auth.uid()::text);