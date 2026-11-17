CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('consumables','tools','machinery','vehicles')),
  department text NOT NULL DEFAULT 'Maintenance',
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  unit_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  quantity_in_stock integer NOT NULL DEFAULT 0 CHECK (quantity_in_stock >= 0),
  reorder_threshold integer NOT NULL DEFAULT 0 CHECK (reorder_threshold >= 0),
  reorder_quantity integer NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
  is_discontinued boolean NOT NULL DEFAULT false,
  service_interval_days integer CHECK (service_interval_days IS NULL OR service_interval_days > 0),
  last_service_date date,
  next_service_date date,
  current_mileage_or_hours integer,
  next_service_mileage_or_hours integer,
  assigned_to_user_id uuid,
  reorder_notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  user_name text NOT NULL,
  transaction_type text NOT NULL CHECK (transaction_type IN ('consume','restock','adjustment','tool_checkout','tool_checkin','service_logged')),
  quantity_change integer NOT NULL DEFAULT 0,
  room_id uuid REFERENCES public.hotel_rooms(id) ON DELETE SET NULL,
  location_or_purpose text NOT NULL DEFAULT '',
  maintenance_request_id uuid REFERENCES public.maintenance_requests(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_transactions_item_idx ON public.inventory_transactions(item_id, created_at DESC);
CREATE INDEX inventory_transactions_created_idx ON public.inventory_transactions(created_at DESC);

CREATE OR REPLACE FUNCTION public.can_manage_inventory() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(),'admin')
    OR EXISTS (SELECT 1 FROM public.department_supervisors WHERE user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.employees WHERE user_id = auth.uid() AND active AND is_leader)
  )
$$;

CREATE OR REPLACE FUNCTION public.touch_inventory_item() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.quantity_in_stock > NEW.reorder_threshold THEN NEW.reorder_notified_at := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_items_touch BEFORE INSERT OR UPDATE ON public.inventory_items
FOR EACH ROW EXECUTE FUNCTION public.touch_inventory_item();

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
  ELSIF _type = 'tool_checkout' THEN
    IF it.category <> 'tools' THEN RAISE EXCEPTION 'Only tools can be checked out'; END IF;
    IF it.assigned_to_user_id IS NOT NULL THEN RAISE EXCEPTION 'Tool is already checked out'; END IF;
    delta := 0;
    UPDATE public.inventory_items SET assigned_to_user_id = auth.uid() WHERE id = it.id RETURNING * INTO it;
  ELSIF _type = 'tool_checkin' THEN
    IF it.category <> 'tools' THEN RAISE EXCEPTION 'Only tools can be returned'; END IF;
    IF it.assigned_to_user_id IS NULL THEN RAISE EXCEPTION 'Tool is not checked out'; END IF;
    IF it.assigned_to_user_id <> auth.uid() AND NOT mgr THEN RAISE EXCEPTION 'Only the holder or a supervisor can return this tool'; END IF;
    delta := 0;
    UPDATE public.inventory_items SET assigned_to_user_id = NULL WHERE id = it.id RETURNING * INTO it;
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
  VALUES (it.id, auth.uid(), coalesce(public.dm_display_name(auth.uid()),'Staff'), _type, delta, _room_id, coalesce(loc,''), _request_id);
  RETURN it;
END $$;
REVOKE ALL ON FUNCTION public.process_inventory_transaction(uuid,text,integer,uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_inventory_transaction(uuid,text,integer,uuid,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_inventory() TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
GRANT SELECT ON public.inventory_transactions TO authenticated;
GRANT ALL ON public.inventory_transactions TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read inventory" ON public.inventory_items FOR SELECT TO authenticated USING (public.can_access_rooms());
CREATE POLICY "managers insert inventory" ON public.inventory_items FOR INSERT TO authenticated WITH CHECK (public.can_manage_inventory());
CREATE POLICY "managers update inventory" ON public.inventory_items FOR UPDATE TO authenticated USING (public.can_manage_inventory()) WITH CHECK (public.can_manage_inventory());
CREATE POLICY "managers delete inventory" ON public.inventory_items FOR DELETE TO authenticated USING (public.can_manage_inventory());
CREATE POLICY "staff read inventory log" ON public.inventory_transactions FOR SELECT TO authenticated USING (public.can_access_rooms());

INSERT INTO public.inventory_items (category,name,description,unit_price,quantity_in_stock,reorder_threshold,reorder_quantity) VALUES
('consumables','Light Bulbs 18W','Light Bulbs Hallways and ceiling lamps',5.90,35,20,100),
('consumables','Light Bulbs 13W','Light Bulbs Rooms Ceiling',3.50,18,20,50),
('consumables','Light Bulbs 26W','Light Bulbs Bathroom Ceiling',5.90,0,10,50),
('consumables','Neon Tubes 18W','Tubes For Hallways and office Ceiling Panel lamps',2.90,22,10,50),
('consumables','Led Light bulbs E27','For ceiling Fans',8.90,21,20,50),
('consumables','Toilette lid','Toilette lids for Guest rooms',49.99,6,5,5),
('consumables','Water Cistern Flashing valve','For guest rooms',25.00,6,5,10),
('consumables','Water Cistern Flashing mechanism','Flashing Mechanism',31.00,5,5,10),
('consumables','Sink Trap','Guest room Sink drain trap',7.50,10,8,10),
('consumables','Batteries (AAA)','AAA',0.90,60,20,100),
('consumables','Batteries (AA)','AA',1.10,60,20,100),
('consumables','Paint (Guestrooms)','Guestrooms',7.44,17,5,15),
('consumables','Paint (Offices & Laundry)','Office Rooms and Guest Laundrys',7.44,15,5,15);