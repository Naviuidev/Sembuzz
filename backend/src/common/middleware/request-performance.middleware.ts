import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import {
  createRequestPerformanceStore,
  requestPerformanceStorage,
} from '../performance/request-performance.context';

/** Binds per-request DB timing accumulation (used with Prisma middleware). */
@Injectable()
export class RequestPerformanceMiddleware implements NestMiddleware {
  use(_req: Request, _res: Response, next: NextFunction) {
    requestPerformanceStorage.run(createRequestPerformanceStore(), () => next());
  }
}