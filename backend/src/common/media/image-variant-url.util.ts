import * as path from 'path';
import {
  IMAGE_VARIANT_SUFFIX,
  type ImageVariantName,
} from './image-variants.config';
import { isOptimizablePublicImagePath } from './public-upload-dirs';

const STORED_IMAGE_PATH = /^(\/uploads\/.+?)\.(jpe?g|png|webp)(\?.*)?$/i;

/**
 * Map a stored original path to a variant path (same host / relative prefix).
 * Returns null when the URL is not a raster upload path we optimize.
 */
export function variantPathForStoredUrl(
  storedUrl: string | null | undefined,
  variant: ImageVariantName,
): string | null {
  const u = (storedUrl ?? '').trim();
  if (!u || !isOptimizablePublicImagePath(u)) return null;
  const pathOnly = u.split('?')[0] ?? u;
  const m = pathOnly.match(STORED_IMAGE_PATH);
  if (!m) return null;
  const query = m[3] ?? '';
  return `${m[1]}${IMAGE_VARIANT_SUFFIX[variant]}${query}`;
}

/** Apply variant mapping to a fully resolved asset URL (web/mobile `imageSrc` output). */
export function variantUrlForResolvedAsset(
  resolvedUrl: string,
  variant: ImageVariantName,
): string {
  if (!resolvedUrl) return resolvedUrl;
  try {
    if (resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://')) {
      const parsed = new URL(resolvedUrl);
      const mapped = variantPathForStoredUrl(parsed.pathname, variant);
      if (!mapped) return resolvedUrl;
      return `${parsed.origin}${mapped}${parsed.search}`;
    }
    const mapped = variantPathForStoredUrl(resolvedUrl, variant);
    return mapped ?? resolvedUrl;
  } catch {
    return resolvedUrl;
  }
}

export function publicUrlToAbsoluteFilePath(publicUrl: string): string {
  const pathOnly = (publicUrl.split('?')[0] ?? '').trim();
  const rel = pathOnly.replace(/^\//, '');
  return path.join(process.cwd(), rel);
}