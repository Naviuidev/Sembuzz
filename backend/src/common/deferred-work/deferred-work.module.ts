import { Global, Module } from '@nestjs/common';
import { DeferredWorkService } from './deferred-work.service';

@Global()
@Module({
  providers: [DeferredWorkService],
  exports: [DeferredWorkService],
})
export class DeferredWorkModule {}