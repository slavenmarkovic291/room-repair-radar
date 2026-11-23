export const ASSET_CATEGORIES = ['TV', 'Microwave', 'Modem / Router', 'Alarm clock', 'Refrigerator', 'Hairdryer', 'Coffee maker', 'Safe', 'Telephone', 'Air conditioner', 'Other'];
export const ASSET_STATUSES = ['working', 'defective', 'replaced', 'removed'] as const;
export function validAsset(input: { room_id: string; name: string; serial_number: string }) {
  return Boolean(input.room_id && input.name.trim() && input.serial_number.trim());
}
export function matchesAsset(asset: { name: string; category: string; brand: string; model: string; serial_number: string; hotel_rooms: { number: string } | null }, search: string) {
  return [asset.name, asset.category, asset.brand, asset.model, asset.serial_number, asset.hotel_rooms?.number].join(' ').toLowerCase().includes(search.trim().toLowerCase());
}

export type AssetFilters = { search: string; room: string; category: string; floor: string; roomType: string };
export const EMPTY_ASSET_FILTERS: AssetFilters = { search: '', room: 'all', category: 'all', floor: 'all', roomType: 'all' };
export type FilterableAsset = Parameters<typeof matchesAsset>[0] & { room_id: string; hotel_rooms: { number: string; floor: number; category: string } | null };
export function filterAssets<T extends FilterableAsset>(assets: T[], filters: AssetFilters): T[] {
  return assets.filter(a => matchesAsset(a, filters.search)
    && (filters.room === 'all' || a.room_id === filters.room)
    && (filters.category === 'all' || a.category === filters.category)
    && (filters.floor === 'all' || String(a.hotel_rooms?.floor) === filters.floor)
    && (filters.roomType === 'all' || a.hotel_rooms?.category === filters.roomType));
}
export function groupAssets<T extends FilterableAsset>(assets: T[]) {
  const groups = new Map<string, { roomId: string; room: T['hotel_rooms']; assets: T[] }>();
  for (const asset of assets) {
    const group = groups.get(asset.room_id);
    if (group) group.assets.push(asset);
    else groups.set(asset.room_id, { roomId: asset.room_id, room: asset.hotel_rooms, assets: [asset] });
  }
  return [...groups.values()].sort((a, b) => (a.room?.number ?? '').localeCompare(b.room?.number ?? '', 'en', { numeric: true }));
}
export function assetReport(assets: (FilterableAsset & { status: string; installed_on: string | null; warranty_until: string | null; note: string; created_by_name: string; created_at: string; updated_by_name: string; updated_at: string })[]) {
  return {
    id: 'filtered-assets', title: 'Room equipment & serial numbers',
    headers: ['Room', 'Floor', 'Room type', 'Device type', 'Device', 'Brand', 'Model', 'Serial number', 'Condition', 'Installed', 'Warranty until', 'Notes', 'Added by', 'Added (UTC)', 'Updated by', 'Updated (UTC)'],
    rows: assets.map(a => [a.hotel_rooms?.number ?? '', a.hotel_rooms?.floor ?? '', a.hotel_rooms?.category ?? '', a.category, a.name, a.brand, a.model, a.serial_number, a.status, a.installed_on ?? '', a.warranty_until ?? '', a.note, a.created_by_name, a.created_at, a.updated_by_name, a.updated_at]),
  };
}