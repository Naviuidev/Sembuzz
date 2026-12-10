import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import {
  IMAGE_VARIANT_SUFFIX,
  IMAGE_VARIANT_WEBP_QUALITY,
  IMAGE_VARIANT_WIDTHS,
  type ImageVariantName,
} from './image-variants.config';

const RASTER_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export type GenerateVariantsResult = {
  generated: ImageVariantName[];
  skipped: boolean;
  reason?: string;
};

/**
 * Write `.thumb.webp`, `.feed.webp`, and `.detail.webp` beside the original.
 * Does not modify or replace the original file.
 */
export async function generateImageVariants(
  absoluteOriginalPath: string,
): Promise<GenerateVariantsResult> {
  if (!fs.existsSync(absoluteOriginalPath)) {
    return { generated: [], skipped: true, reason: 'missing_file' };
  }

  const ext = path.extname(absoluteOriginalPath).toLowerCase();
  if (ext === '.gif') {
    return { generated: [], skipped: true, reason: 'gif_preserved' };
  }
  if (!RASTER_EXT.has(ext)) {
    return { generated: [], skipped: true, reason: 'unsupported_ext' };
  }

  let meta: sharp.Metadata;
  try {
    meta = await sharp(absoluteOriginalPath).metadata();
  } catch {
    return { generated: [], skipped: true, reason: 'unreadable' };
  }
  if (meta.format === 'gif') {
    return { generated: [], skipped: true, reason: 'gif_preserved' };
  }

  const dir = path.dirname(absoluteOriginalPath);
  const base = path.basename(absoluteOriginalPath, ext);
  const generated: ImageVariantName[] = [];

  for (const variant of Object.keys(IMAGE_VARIANT_WIDTHS) as ImageVariantName[]) {
    const width = IMAGE_VARIANT_WIDTHS[variant];
    const outName = `${base}${IMAGE_VARIANT_SUFFIX[variant]}`;
    const outPath = path.join(dir, outName);
    try {
      await sharp(absoluteOriginalPath)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: IMAGE_VARIANT_WEBP_QUALITY })
        .toFile(outPath);
      generated.push(variant);
    } catch {
      /* leave absent; clients fall back to original */
    }
  }

  return { generated, skipped: false };
}