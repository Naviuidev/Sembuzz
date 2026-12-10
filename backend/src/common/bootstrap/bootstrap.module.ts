import { Global, Module } from '@nestjs/common';
import { UploadDirectoriesService } from './upload-directories.service';

@Global()
@Module({
  providers: [UploadDirectoriesService],
})
export class BootstrapModule {}