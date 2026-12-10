import { getAssetBaseUrl } from '../config/env';

function stripQuotes(raw: string): string {
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  if (v === 'null' || v === 'undefined') return '';
  return v;
}

/**
 * Same as web: /uploads/* always resolved against API base (fixes banner URLs stored with wrong host).
 * Other https URLs unchanged.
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

/** School logos in lists — skip inline base64 blobs (iOS Image.prefetch / memory issues). */
export function schoolLogoSrc(url: string | null | undefined): string {
  const u = stripQuotes(typeof url === 'string' ? url : '');
  if (!u || u.startsWith('data:')) return '';
  return imageSrc(u);
}

export function canPrefetchImage(url: string): boolean {
  const u = stripQuotes(url).trim();
  if (!u || u.startsWith('data:')) return false;
  return true;
}

/**
 * Club/social icon field: uploaded files are stored as `/uploads/...` (or `http(s)`).
 * Bootstrap (`bi-*`) / Font Awesome (`fa-*`) are not image URLs.
 */
export function isImageIconValue(icon: string | null | undefined): boolean {
  const t = stripQuotes(typeof icon === 'string' ? icon : '');
  if (!t) return false;
  if (/^bi-/i.test(t) || /^fa-/.test(t) || /^fa\s/i.test(t)) return false;
  if (t.startsWith('http://') || t.startsWith('https://')) return true;
  if (t.startsWith('/uploads') || t.startsWith('uploads/')) return true;
  return /\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(t);
}
