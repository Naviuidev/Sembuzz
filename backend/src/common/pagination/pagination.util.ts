export const DEFAULT_ADMIN_PAGE_SIZE = 50;
export const MAX_ADMIN_PAGE_SIZE = 100;
export const DEFAULT_FEED_LIMIT = 100;
export const MAX_FEED_LIMIT = 500;
export const MAX_LEGACY_ADMIN_LIST = 500;

export type OffsetPaginationQuery = {
  page?: string;
  pageSize?: string;
};

export type ParsedOffsetPagination = {
  wantsPagination: boolean;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
};

export function parseOffsetPagination(
  query: OffsetPaginationQuery | undefined,
  options?: { defaultPageSize?: number; maxPageSize?: number },
): ParsedOffsetPagination {
  const maxPageSize = options?.maxPageSize ?? MAX_ADMIN_PAGE_SIZE;
  const defaultPageSize = options?.defaultPageSize ?? DEFAULT_ADMIN_PAGE_SIZE;
  const wantsPagination =
    query != null &&
    ((query.page != null && String(query.page).trim() !== '') ||
      (query.pageSize != null && String(query.pageSize).trim() !== ''));

  let page = 1;
  let pageSize = defaultPageSize;
  if (query?.page != null && String(query.page).trim() !== '') {
    const parsed = Number.parseInt(String(query.page), 10);
    if (Number.isFinite(parsed) && parsed >= 1) page = parsed;
  }
  if (query?.pageSize != null && String(query.pageSize).trim() !== '') {
    const parsed = Number.parseInt(String(query.pageSize), 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      pageSize = Math.min(parsed, maxPageSize);
    }
  }

  return {
    wantsPagination,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

export type PaginatedItems<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};

export type CursorLimitQuery = {
  limit?: string;
  cursorUpdatedAt?: string;
  cursorId?: string;
};

export type ParsedCursorLimit = {
  take: number;
  cursorAt: Date | null;
  cursorId: string | null;
  cursorValid: boolean;
};

export function parseCursorLimit(
  query: CursorLimitQuery | undefined,
  options?: { defaultLimit?: number; maxLimit?: number },
): ParsedCursorLimit {
  const defaultLimit = options?.defaultLimit ?? DEFAULT_FEED_LIMIT;
  const maxLimit = options?.maxLimit ?? MAX_FEED_LIMIT;
  let take = defaultLimit;
  if (query?.limit != null && String(query.limit).trim() !== '') {
    const parsed = Number.parseInt(String(query.limit), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      take = Math.min(parsed, maxLimit);
    }
  }
  const cursorAt =
    typeof query?.cursorUpdatedAt === 'string' && query.cursorUpdatedAt.trim()
      ? new Date(query.cursorUpdatedAt.trim())
      : null;
  const cursorId =
    typeof query?.cursorId === 'string' && query.cursorId.trim() ? query.cursorId.trim() : null;
  const cursorValid =
    cursorAt != null && !Number.isNaN(cursorAt.getTime()) && Boolean(cursorId);
  return { take, cursorAt, cursorId, cursorValid };
}

/** Prisma-style cursor on (updatedAt desc, id desc). */
export function buildUpdatedAtIdCursorWhere(
  cursorAt: Date,
  cursorId: string,
): { OR: Array<Record<string, unknown>> } {
  return {
    OR: [
      { updatedAt: { lt: cursorAt } },
      { updatedAt: cursorAt, id: { lt: cursorId } },
    ],
  };
}

export type CreatedAtCursorQuery = {
  limit?: string;
  cursorCreatedAt?: string;
  cursorId?: string;
};

export function parseCreatedAtCursorLimit(
  query: CreatedAtCursorQuery | undefined,
  options?: { defaultLimit?: number; maxLimit?: number },
) {
  const base = parseCursorLimit(
    {
      limit: query?.limit,
      cursorUpdatedAt: query?.cursorCreatedAt,
      cursorId: query?.cursorId,
    },
    options,
  );
  return base;
}

export function buildCreatedAtIdCursorWhere(
  cursorAt: Date,
  cursorId: string,
): { OR: Array<Record<string, unknown>> } {
  return buildDateFieldIdCursorWhere('createdAt', cursorAt, cursorId);
}

/** Cursor for `orderBy: [{ [field]: 'desc' }, { id: 'desc' }]`. */
export function buildDateFieldIdCursorWhere(
  field: 'createdAt' | 'updatedAt' | 'deliveredAt',
  cursorAt: Date,
  cursorId: string,
): { OR: Array<Record<string, unknown>> } {
  return {
    OR: [
      { [field]: { lt: cursorAt } },
      { [field]: cursorAt, id: { lt: cursorId } },
    ],
  };
}