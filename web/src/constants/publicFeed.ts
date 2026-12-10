/** First / subsequent feed pages — smaller first paint than loading 100 rows at once. */
export const PUBLIC_EVENTS_FEED_PAGE_SIZE = 50;

/** Upper bound for calendar/search/admin-style full pulls. */
export const PUBLIC_EVENTS_BULK_LIMIT = 500;

export type PublicApprovedEventsCursor = {
  updatedAt: string;
  id: string;
};