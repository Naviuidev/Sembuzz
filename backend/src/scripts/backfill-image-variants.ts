/**
 * Optional backfill for WebP variants beside existing public upload originals.
 *
 * Usage:
 *   npx tsx src/scripts/backfill-image-variants.ts              # dry-run (default)
 *   npx tsx src/scripts/backfill-image-variants.ts --execute    # write files
 *   npx tsx src/scripts/backfill-image-variants.ts --limit=100
 *
 * Does not delete or overwrite originals. Skips GIFs and non-public folders.
 */
import * as fs from 'fs';
import * as path from 'path';
import { generateImageVariants } from '../common/media/image-variant-generate';
import {
  isOptimizablePublicImagePath,
  PUBLIC_IMAGE_UPLOAD_SEGMENTS,
} from '../common/media/public-upload-dirs';

const uploadsRoot = path.join(process.cwd(), 'uploads');

function parseArgs() {
  const execute = process.argv.includes('--execute');
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : undefined;
  return { execute, limit: Number.isFinite(limit) ? limit : undefined };
}

function walkRasterFiles(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkRasterFiles(full, out);
      continue;
    }
    if (!/\.(jpe?g|png|webp)$/i.test(name)) continue;
    if (/\.(thumb|feed|detail)\.webp$/i.test(name)) continue;
    const relFromCwd = `/${path.relative(process.cwd(), full).replace(/\\/g, '/')}`;
    if (isOptimizablePublicImagePath(relFromCwd)) {
      out.push(full);
    }
  }
}

async function main() {
  const { execute, limit } = parseArgs();
  console.log(
    JSON.stringify({
      mode: execute ? 'execute' : 'dry-run',
      segments: [...PUBLIC_IMAGE_UPLOAD_SEGMENTS],
      uploadsRoot,
      limit: limit ?? null,
    }),
  );

  const candidates: string[] = [];
  for (const segment of PUBLIC_IMAGE_UPLOAD_SEGMENTS) {
    walkRasterFiles(path.join(uploadsRoot, segment), candidates);
  }

  const slice = limit != null ? candidates.slice(0, limit) : candidates;
  let wouldProcess = 0;
  let generated = 0;

  for (const absolutePath of slice) {
    wouldProcess += 1;
    if (!execute) {
      console.log(`[dry-run] ${absolutePath}`);
      continue;
    }
    const result = await generateImageVariants(absolutePath);
    if (result.generated.length > 0) generated += 1;
    console.log(
      JSON.stringify({
        file: absolutePath,
        generated: result.generated,
        skipped: result.skipped,
        reason: result.reason,
      }),
    );
  }

  console.log(
    JSON.stringify({
      done: true,
      candidates: slice.length,
      wouldProcess,
      filesWithNewVariants: execute ? generated : 0,
    }),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});