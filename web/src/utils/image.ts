import { getAssetBaseUrl } from '../config/apiBase';

/** Strip accidental JSON quotes from stored URLs */
function stripQuotes(raw: string): string {
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  if (v === 'null' || v === 'undefined') return '';
  return v;
}

/**
 * Resolve image URL for display.
 * - Paths under /uploads use `getAssetBaseUrl()` (see `VITE_ASSET_BASE_URL` when API is local).
 * - Other https URLs (e.g. external CDNs) are left unchanged.
 */
const UPLOAD_RASTER_PATH = /^(\/uploads\/.+?)\.(jpe?g|png|webp)(\?.*)?$/i;
const UPLOAD_VARIANT_SUFFIX = {
  thumb: '.thumb.webp',
  feed: '.feed.webp',
  detail: '.detail.webp',
} as const;

export type ImageUploadVariant = keyof typeof UPLOAD_VARIANT_SUFFIX;

function variantPathForUpload(pathname: string, variant: ImageUploadVariant): string | null {
  const pathOnly = pathname.split('?')[0] ?? pathname;
  const m = pathOnly.match(UPLOAD_RASTER_PATH);
  if (!m) return null;
  const query = m[3] ?? '';
  return `${m[1]}${UPLOAD_VARIANT_SUFFIX[variant]}${query}`;
}

/**
 * Prefer optimized WebP variants for public uploads; falls back to original when missing (use onError in UI).
 */
export function imageSrcWithVariant(
  url: string | null | undefined,
  variant: ImageUploadVariant,
): string {
  const original = imageSrc(url);
  if (!original) return '';

  try {
    if (original.startsWith('http://') || original.startsWith('https://')) {
      const parsed = new URL(original);
      const mapped = variantPathForUpload(parsed.pathname, variant);
      if (!mapped) return original;
      return `${parsed.origin}${mapped}${parsed.search}`;
    }
    const mapped = variantPathForUpload(original, variant);
    return mapped ?? original;
  } catch {
    return original;
  }
}

export function imageSrc(url: string | null | undefined): string {
  const u = stripQuotes(typeof url === 'string' ? url : '');
  if (!u) return '';
  if (u.startsWith('data:')) return u;

  const base = getAssetBaseUrl().replace(/\/$/, '');

  if (u.startsWith('http://') || u.startsWith('https://')) {
    try {
      const parsed = new URL(u);
      if (parsed.pathname.startsWith('/uploads')) {
        return `${base}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      /* invalid URL */
    }
    return u;
  }

  let path = u.startsWith('/') ? u : `/${u}`;
  if (!path.startsWith('/uploads')) {
    path = `/uploads${path}`;
  }
  return `${base}${path}`;
}

/**
 * Club/social icon field: uploads are stored as `/uploads/...` paths; only `http(s)` was
 * treated as images before, which hid relative upload paths.
 */
export function isImageIconValue(icon: string | null | undefined): boolean {
  const u = stripQuotes(typeof icon === 'string' ? icon : '');
  if (!u) return false;
  if (/^bi-/i.test(u) || /^fa-/.test(u) || /^fa\s/i.test(u)) return false;
  if (u.startsWith('http://') || u.startsWith('https://')) return true;
  if (u.startsWith('/uploads') || u.startsWith('uploads/')) return true;
  return /\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(u);
}
