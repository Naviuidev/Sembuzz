import { MAX_LEGACY_ADMIN_LIST, type PaginatedItems, type ParsedOffsetPagination } from './pagination.util';

/** Legacy clients: plain array capped at `legacyMax`. Paginated clients: `{ items, page, pageSize, total }`. */
export async function fetchOffsetList<T>(
  pagination: ParsedOffsetPagination,
  legacyMax: number,
  load: (skip: number, take: number) => Promise<T[]>,
  count: () => Promise<number>,
): Promise<T[] | PaginatedItems<T>> {
  if (!pagination.wantsPagination) {
    return load(0, Math.min(legacyMax, MAX_LEGACY_ADMIN_LIST));
  }
  const [items, total] = await Promise.all([
    load(pagination.skip, pagination.take),
    count(),
  ]);
  return {
    items,
    page: pagination.page,
    pageSize: pagination.pageSize,
    total,
  };
}