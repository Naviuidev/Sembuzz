/**
 * Upload path segments (under `/uploads/<segment>/`) eligible for WebP variant generation.
 * Excludes verification docs, query/chat attachments, and other non-public media.
 */
export const PUBLIC_IMAGE_UPLOAD_SEGMENTS = new Set([
  'school-admin-post-images',
  'subcategory-admin-event-images',
  'subcategory-admin-blog-images',
  'external-admin-event-images',
  'category-admin-sponsored-ads',
  'category-admin-banner-ads',
  'ads-admin-sponsored-ads',
  'ads-admin-banner-ads',
  'school-admin-upcoming-images',
  'school-admin-club-icons',
  'subcategory-admin-group-chat-icons',
  'post-images',
  'blog-images',
  'sponsored-images',
  'banner-images',
  'club-icons',
  'external-config',
]);

/** Segments that must not be cached publicly or served from a CDN. */
export const PROTECTED_UPLOAD_SEGMENTS = new Set([
  'registration-docs',
  'profile-pics',
  'profile-pictures',
  'query-attachments',
  'category-admin-query-attachments',
  'subcategory-admin-query-attachments',
  'chat-attachments',
  'master-admin-docs',
  'master-admin-developer-docs',
]);

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const VARIANT_MARKER = /\.(thumb|feed|detail)\.webp$/i;

export function uploadUrlSegment(publicUrlPath: string): string | null {
  const pathOnly = publicUrlPath.split('?')[0] ?? '';
  const normalized = pathOnly.startsWith('/uploads/')
    ? pathOnly.slice('/uploads/'.length)
    : pathOnly.startsWith('uploads/')
      ? pathOnly.slice('uploads/'.length)
      : null;
  if (!normalized) return null;
  const segment = normalized.split('/')[0];
  return segment || null;
}

export function isOptimizablePublicImagePath(publicUrlPath: string): boolean {
  const segment = uploadUrlSegment(publicUrlPath);
  if (!segment || !PUBLIC_IMAGE_UPLOAD_SEGMENTS.has(segment)) return false;
  const pathOnly = (publicUrlPath.split('?')[0] ?? '').trim();
  if (!IMAGE_EXT.test(pathOnly)) return false;
  if (VARIANT_MARKER.test(pathOnly)) return false;
  return true;
}

export function isPublicCacheableUploadPath(requestPath: string): boolean {
  const segment = uploadUrlSegment(`/uploads${requestPath.startsWith('/') ? requestPath : `/${requestPath}`}`);
  if (!segment) return false;
  if (PROTECTED_UPLOAD_SEGMENTS.has(segment)) return false;
  return PUBLIC_IMAGE_UPLOAD_SEGMENTS.has(segment);
}

export function isProtectedUploadPath(requestPath: string): boolean {
  const segment = uploadUrlSegment(`/uploads${requestPath.startsWith('/') ? requestPath : `/${requestPath}`}`);
  return segment != null && PROTECTED_UPLOAD_SEGMENTS.has(segment);
}