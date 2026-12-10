import { Injectable } from '@nestjs/common';
import { type ImageVariantName } from './image-variants.config';
import { ImageVariantProcessorService } from './image-variant-processor.service';
import { variantPathForStoredUrl } from './image-variant-url.util';

export type PublicImageUploadResponse = {
  url: string;
  thumbUrl?: string;
  feedUrl?: string;
  detailUrl?: string;
};

@Injectable()
export class PublicImageUploadService {
  constructor(private readonly processor: ImageVariantProcessorService) {}

  /**
   * Call after persisting the original file. DB should continue to store `url` only.
   */
  completeUpload(storedPublicUrl: string): PublicImageUploadResponse {
    this.processor.scheduleForPublicUrl(storedPublicUrl);
    return {
      url: storedPublicUrl,
      thumbUrl: variantPathForStoredUrl(storedPublicUrl, 'thumb') ?? undefined,
      feedUrl: variantPathForStoredUrl(storedPublicUrl, 'feed') ?? undefined,
      detailUrl: variantPathForStoredUrl(storedPublicUrl, 'detail') ?? undefined,
    };
  }
}

export function optionalVariantUrls(
  storedPublicUrl: string,
): Pick<PublicImageUploadResponse, 'thumbUrl' | 'feedUrl' | 'detailUrl'> {
  const pick = (v: ImageVariantName) => variantPathForStoredUrl(storedPublicUrl, v) ?? undefined;
  return {
    thumbUrl: pick('thumb'),
    feedUrl: pick('feed'),
    detailUrl: pick('detail'),
  };
}