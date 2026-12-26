export function moduleSearch(search: Record<string, unknown>): { module?: string; supply?: string } {
  return {
    ...(typeof search['module'] === 'string' ? { module: search['module'] } : {}),
    ...(typeof search['supply'] === 'string' ? { supply: search['supply'] } : {}),
  };
}