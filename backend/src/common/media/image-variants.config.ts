/** WebP output presets (width in px, without enlargement). */
export const IMAGE_VARIANT_WIDTHS = {
  thumb: 320,
  feed: 800,
  detail: 1200,
} as const;

export type ImageVariantName = keyof typeof IMAGE_VARIANT_WIDTHS;

/** File suffix next to the original, e.g. `photo.jpg` → `photo.feed.webp` */
export const IMAGE_VARIANT_SUFFIX: Record<ImageVariantName, string> = {
  thumb: '.thumb.webp',
  feed: '.feed.webp',
  detail: '.detail.webp',
};

export const IMAGE_VARIANT_WEBP_QUALITY = Math.min(
  95,
  Math.max(60, Number(process.env.IMAGE_VARIANT_WEBP_QUALITY ?? 82)),
);