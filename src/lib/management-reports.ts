import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { costPerRoom, mttr, topDefects, traffic } from './kpi';
type TableName = keyof Database['public']['Tables'];
type Row = Record<string, unknown>;
export type Report = { id: string; title: string; headers: string[]; rows: (string | number)[][]; valueFormula?: { stock: number; price: number; total: number } | undefined };
type Source = { id: string; title: string; table: TableName; fields: [string, string][]; filter?: [string, string]; valueFormula?: Report['valueFormula'] };
const inventoryFields: [string, string][] = [['name', 'Item'], ['description', 'Description'], ['department', 'Department'], ['quantity_in_stock', 'In stock'], ['reorder_threshold', 'Reorder threshold'], ['reorder_quantity', 'Reorder quantity'], ['unit_price', 'Unit price (USD)'], ['value', 'Stock value (USD)'], ['is_discontinued', 'Discontinued']];
const equipmentFields: [string, string][] = [['name', 'Item'], ['description', 'Description'], ['department', 'Department'], ['current_holder_name', 'Current holder'], ['assigned_to_user_id', 'Holder ID'], ['service_interval_days', 'Interval (days)'], ['last_service_date', 'Last service'], ['next_service_date', 'Next service'], ['current_mileage_or_hours', 'Mileage / hours'], ['next_service_mileage_or_hours', 'Next service mileage / hours'], ['is_discontinued', 'Discontinued']];
const auditFields: [string, string][] = [['inventory_items.name', 'Item'], ['inventory_items.category', 'Category'], ['transaction_type', 'Action'], ['quantity_change', 'Quantity change'], ['user_name', 'Employee'], ['created_at', 'Date / time (UTC)'], ['location_or_purpose', 'Destination / purpose'], ['hotel_rooms.number', 'Room'], ['maintenance_request_id', 'Repair ticket ID']];
export const REPORT_SOURCES: Source[] = [
  { id: 'rooms', title: 'Rooms', table: 'hotel_rooms', fields: [['number', 'Room'], ['floor', 'Floor'], ['wing', 'Wing'], ['category', 'Category'], ['status', 'Status']] },
  { id: 'room-checks', title: 'Room check history', table: 'room_checks', fields: [['hotel_rooms.number', 'Room'], ['item', 'Check item'], ['status', 'Status'], ['size', 'Size'], ['note', 'Note'], ['checker_name', 'Employee'], ['checked_at', 'Date / time (UTC)']] },
  { id: 'repairs', title: 'Repairs', table: 'maintenance_requests', fields: [['title', 'Title'], ['location', 'Location'], ['description', 'Description'], ['priority', 'Priority'], ['status', 'Status'], ['reporter_name', 'Reported by'], ['created_at', 'Reported (UTC)'], ['progress', 'Progress'], ['finisher_name', 'Finished by'], ['finished_at', 'Finished (UTC)']] },
  { id: 'consumables', title: 'Consumables inventory', table: 'inventory_items', fields: inventoryFields, filter: ['category', 'consumables'], valueFormula: { stock: 3, price: 6, total: 7 } },
  ...(['tools', 'machinery', 'vehicles'] as const).map(id => ({ id, title: { tools: 'Tools & equipment', machinery: 'Machinery', vehicles: 'Vehicles & fleet' }[id], table: 'inventory_items' as const, fields: equipmentFields, filter: ['category', id] as [string, string] })),
  { id: 'keys', title: 'Key & transponder list', table: 'inventory_items', fields: [['name', 'Key / transponder'], ['description', 'Description'], ['department', 'Department'], ['availability', 'Status'], ['current_holder_name', 'Current holder'], ['updated_at', 'Updated (UTC)']], filter: ['category', 'keys'] },
  { id: 'key-history', title: 'Key checkout & return history', table: 'inventory_transactions', fields: auditFields, filter: ['keys', 'keys'] },
  { id: 'audit', title: 'Transaction & audit log', table: 'inventory_transactions', fields: auditFields },
  { id: 'requests', title: 'Supply purchase requests', table: 'supply_requests', fields: [['item', 'Item'], ['quantity', 'Quantity'], ['status', 'Order status'], ['urgency', 'Urgency'], ['requester_name', 'Requested by'], ['buyer', 'Buyer'], ['vendor', 'Vendor'], ['notes', 'Notes'], ['created_at', 'Created (UTC)'], ['updated_at', 'Updated (UTC)']] },
  { id: 'meters', title: 'Meter readings', table: 'meter_readings', fields: [['meter_type', 'Utility'], ['reading_value', 'Reading'], ['unit', 'Unit'], ['note', 'Note'], ['recorder_name', 'Recorded by'], ['recorded_at', 'Recorded (UTC)'], ['photo_available', 'Photo proof available']] },
  { id: 'safety', title: 'Fire & life safety', table: 'safety_items', fields: [['kind', 'Type'], ['item_name', 'Item'], ['location', 'Location'], ['interval_months', 'Interval (months)'], ['last_inspection_date', 'Last inspection'], ['next_due_date', 'Next due'], ['inspector_name', 'Inspector'], ['updated_by_name', 'Recorded by'], ['updated_at', 'Updated (UTC)']] },
  { id: 'assets', title: 'Room equipment & serial numbers', table: 'room_assets', fields: [['hotel_rooms.number', 'Room'], ['category', 'Device type'], ['name', 'Device'], ['brand', 'Brand'], ['model', 'Model'], ['serial_number', 'Serial number'], ['status', 'Condition'], ['installed_on', 'Installed'], ['warranty_until', 'Warranty until'], ['note', 'Notes'], ['created_by_name', 'Added by'], ['created_at', 'Added (UTC)'], ['updated_by_name', 'Updated by'], ['updated_at', 'Updated (UTC)']] },
  { id: 'feed', title: 'Team feed', table: 'team_feed', fields: [['body', 'Message'], ['author_name', 'Employee'], ['created_at', 'Date / time (UTC)']] },
  { id: 'staff', title: 'Staff register', table: 'employees', fields: [['name', 'Employee'], ['position', 'Position'], ['active', 'Active'], ['is_leader', 'Leader'], ['weekly_hours', 'Weekly hours']] },
  { id: 'shifts', title: 'Staff shift plan', table: 'shifts', fields: [['employees.name', 'Employee'], ['start_at', 'Start (UTC)'], ['end_at', 'End (UTC)'], ['note', 'Note']] },
];
export const REPORT_OPTIONS = [...REPORT_SOURCES.map(({ id, title }) => ({ id, title })), { id: 'dashboard', title: 'Dashboard KPIs' }];
export async function fetchAllPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) { const { data, error } = await read(from, from + 499); if (error) throw error; rows.push(...(data ?? [])); if (!data || data.length < 500) return rows; }
}
const cell = (row: Row, path: string): string | number => {
  if (path === 'value') return Math.round(Number(row['quantity_in_stock']) * Number(row['unit_price']) * 100) / 100;
  if (path === 'availability') return row['assigned_to_user_id'] ? 'Checked out' : 'Available';
  if (path === 'photo_available') return row['photo_proof'] ? 'Yes' : 'No';
  const value = path.split('.').reduce<unknown>((v, k) => v && typeof v === 'object' ? (v as Row)[k] : undefined, row);
  return typeof value === 'number' ? value : typeof value === 'boolean' ? value ? 'Yes' : 'No' : value == null ? '' : String(value);
};
export async function loadReports(ids: string[]): Promise<Report[]> {
  const { data: manager, error } = await supabase.rpc('can_manage_inventory');
  if (error) throw error; if (!manager) throw new Error('Management access required');
  const needed = new Set(ids);
  if (needed.has('dashboard')) ['audit', 'room-checks', 'repairs', 'safety', 'tools', 'machinery', 'vehicles'].forEach(id => needed.add(id));
  const data = new Map<string, Row[]>();
  await Promise.all(REPORT_SOURCES.filter(s => needed.has(s.id)).map(async s => {
    const rows = await fetchAllPages<Row>(async (from, to) => {
      const select = s.table === 'inventory_transactions' ? '*,inventory_items(name,category,unit_price),hotel_rooms(number)' : ['room_checks', 'room_assets'].includes(s.table) ? '*,hotel_rooms(number)' : s.table === 'shifts' ? 'id,employee_id,start_at,end_at,note,employees(name)' : s.table === 'employees' ? 'id,name,position,active,is_leader,weekly_hours' : '*';
      let query = supabase.from(s.table).select(select).order('id').range(from, to);
      if (s.filter?.[0] === 'keys') query = query.in('transaction_type', ['key_checkout', 'key_checkin']);
      else if (s.filter) query = query.eq(s.filter[0], s.filter[1]);
      const result = await query;
      return { data: result.data as unknown as Row[] | null, error: result.error };
    }); data.set(s.id, rows);
  }));
  const reports = REPORT_SOURCES.filter(s => ids.includes(s.id)).map(s => ({ id: s.id, title: s.title, headers: s.fields.map(f => f[1]), rows: (data.get(s.id) ?? []).map(r => s.fields.map(f => cell(r, f[0]))), valueFormula: s.valueFormula }));
  if (ids.includes('dashboard')) {
    // Use the same calculations as the on-screen dashboard, but with the full history.
    const transactions = (data.get('audit') ?? []).map(r => ({ transaction_type: String(r['transaction_type']), quantity_change: Number(r['quantity_change']), location_or_purpose: String(r['location_or_purpose']), room_id: r['room_id'] ? String(r['room_id']) : null, inventory_items: r['inventory_items'] as { unit_price: number } | null }));
    const costs = costPerRoom(transactions), defects = topDefects((data.get('room-checks') ?? []).map(r => ({ item: String(r['item']), status: String(r['status']) })));
    const repair = mttr((data.get('repairs') ?? []).map(r => ({ priority: String(r['priority']), created_at: String(r['created_at']), finished_at: r['finished_at'] ? String(r['finished_at']) : null, status: String(r['status']) })));
    const rows: (string | number)[][] = [...costs.map(r => ['Material cost (USD)', r.room, r.cost]), ...defects.map(r => ['Top defect', r['item'], r.count]), ...(['urgent', 'normal'] as const).map(k => ['MTTR (hours)', k, repair[k].hours ?? 'No finished tickets'])];
    for (const id of ['tools', 'machinery', 'vehicles', 'safety']) { const counts = traffic((data.get(id) ?? []).filter(r => !r['is_discontinued']).map(r => (r[id === 'safety' ? 'next_due_date' : 'next_service_date'] as string | null))); for (const [status, count] of Object.entries(counts)) rows.push(['Compliance', `${id}: ${status}`, count]); }
    reports.push({ id: 'dashboard', title: 'Dashboard KPIs', headers: ['Metric', 'Room / group / item', 'Value'], rows, valueFormula: undefined });
  }
  return reports;
}