export const ASSET_CATEGORIES = ['TV', 'Microwave', 'Modem / Router', 'Alarm clock', 'Refrigerator', 'Hairdryer', 'Coffee maker', 'Safe', 'Telephone', 'Air conditioner', 'Other'];
export const ASSET_STATUSES = ['working', 'defective', 'replaced', 'removed'] as const;
export function validAsset(input: { room_id: string; name: string; serial_number: string }) {
  return Boolean(input.room_id && input.name.trim() && input.serial_number.trim());
}
export function matchesAsset(asset: { name: string; category: string; brand: string; model: string; serial_number: string; hotel_rooms: { number: string } | null }, search: string) {
  return [asset.name, asset.category, asset.brand, asset.model, asset.serial_number, asset.hotel_rooms?.number].join(' ').toLowerCase().includes(search.trim().toLowerCase());
}