export function matchesQuery(query: string, ...fields: string[]): boolean {
  return !query || fields.some((field) => field.toLowerCase().includes(query));
}

type ListRow = { readonly name: string; readonly createdAt: string; readonly updatedAt: string };
export function compareListRows(
  a: ListRow,
  b: ListRow,
  sort: {
    readonly field: 'created_at' | 'updated_at' | 'name';
    readonly direction: 'asc' | 'desc';
  },
): number {
  if (sort.direction === 'desc') {
    return compareListRows(b, a, { ...sort, direction: 'asc' });
  }
  if (sort.field === 'name') {
    return a.name.localeCompare(b.name);
  }
  const field = sort.field === 'created_at' ? 'createdAt' : 'updatedAt';
  // A canonical UTC timestamp with whole seconds sorts before any fraction of that second.
  const left = a[field].slice(0, -1);
  const right = b[field].slice(0, -1);
  return Number(left > right) - Number(left < right);
}
