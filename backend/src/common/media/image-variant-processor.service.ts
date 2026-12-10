import { Injectable, Logger } from '@nestjs/common';
import { generateImageVariants } from './image-variant-generate';
import { publicUrlToAbsoluteFilePath } from './image-variant-url.util';
import { isOptimizablePublicImagePath } from './public-upload-dirs';

type QueuedJob = { publicUrl: string; absolutePath: string };

@Injectable()
export class ImageVariantProcessorService {
  private readonly logger = new Logger(ImageVariantProcessorService.name);
  private readonly queue: QueuedJob[] = [];
  private active = 0;
  private readonly maxConcurrency = Math.max(
    1,
    Number(process.env.IMAGE_VARIANT_CONCURRENCY ?? 1),
  );

  private get enabled(): boolean {
    return String(process.env.IMAGE_VARIANTS_ENABLED ?? 'true').toLowerCase() !== 'false';
  }

  /** Queue variant generation; original upload response is not blocked. */
  scheduleForPublicUrl(publicUrl: string): void {
    if (!this.enabled) return;
    if (!isOptimizablePublicImagePath(publicUrl)) return;

    const absolutePath = publicUrlToAbsoluteFilePath(publicUrl);
    const duplicate = this.queue.some((j) => j.absolutePath === absolutePath);
    if (duplicate) return;

    this.queue.push({ publicUrl, absolutePath });
    this.pump();
  }

  /** For backfill / scripts — same queue as live uploads. */
  scheduleAbsolutePath(absolutePath: string, publicUrl?: string): void {
    if (!this.enabled) return;
    const url =
      publicUrl ??
      `/${absolutePath.replace(process.cwd(), '').replace(/\\/g, '/').replace(/^\/+/, '')}`;
    if (!isOptimizablePublicImagePath(url)) return;
    this.queue.push({ publicUrl: url, absolutePath });
    this.pump();
  }

  private pump(): void {
    while (this.active < this.maxConcurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.active += 1;
      void generateImageVariants(job.absolutePath)
        .then((result) => {
          if (result.skipped && result.reason && result.reason !== 'missing_file') {
            this.logger.debug(
              JSON.stringify({
                type: 'image_variant_skipped',
                url: job.publicUrl,
                reason: result.reason,
              }),
            );
          } else if (result.generated.length > 0) {
            this.logger.log(
              JSON.stringify({
                type: 'image_variant_generated',
                url: job.publicUrl,
                variants: result.generated,
              }),
            );
          }
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            JSON.stringify({
              type: 'image_variant_failed',
              url: job.publicUrl,
              error: message,
            }),
          );
        })
        .finally(() => {
          this.active -= 1;
          this.pump();
        });
    }
  }
}