/** TanStack key for approved events list — aligned with web public feed scope. */
export function approvedEventsQueryKey(args: {
  school: string | null | undefined;
  subCategoryIds: string[] | undefined;
  dateFilter: string | undefined;
  dateMode: string | undefined;
  paginated: boolean;
}) {
  const subKey = args.subCategoryIds?.length ? args.subCategoryIds.slice().sort().join(',') : '';
  return [
    'public',
    'events',
    'approved',
    args.school ?? 'all',
    subKey,
    args.dateFilter ?? '',
    args.dateMode ?? '',
    args.paginated ? 'page' : 'bulk',
  ] as const;
}