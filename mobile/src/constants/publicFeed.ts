export const PUBLIC_EVENTS_FEED_PAGE_SIZE = 50;
export const PUBLIC_EVENTS_BULK_LIMIT = 500;

export type ApprovedEventsCursor = {
  updatedAt: string;
  id: string;
};