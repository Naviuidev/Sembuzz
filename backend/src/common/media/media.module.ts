import { Global, Module } from '@nestjs/common';
import { ImageVariantProcessorService } from './image-variant-processor.service';
import { PublicImageUploadService } from './public-image-upload.service';

@Global()
@Module({
  providers: [ImageVariantProcessorService, PublicImageUploadService],
  exports: [ImageVariantProcessorService, PublicImageUploadService],
})
export class MediaModule {}