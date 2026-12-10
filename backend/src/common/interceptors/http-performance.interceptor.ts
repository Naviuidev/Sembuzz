import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';
import { normalizeHttpPath } from '../performance/http-path.util';
import { HttpPerformanceMetricsService } from '../performance/http-performance-metrics';
import { getRequestDbStats } from '../performance/request-performance.context';

export type HttpPerformanceLogPayload = {
  type: 'http_request';
  method: string;
  path: string;
  status: number;
  durationMs: number;
  dbDurationMs: number;
  dbQueryCount: number;
  responseBytes: string | number;
  correlationId?: string;
};

@Injectable()
export class HttpPerformanceInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HttpPerformance');

  constructor(private readonly metrics: HttpPerformanceMetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { correlationId?: string }>();
    const res = http.getResponse<Response>();
    const start = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => this.finish(req, res, start),
        error: () => this.finish(req, res, start),
      }),
    );
  }

  private finish(req: Request & { correlationId?: string }, res: Response, start: bigint) {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const roundedDuration = Math.round(durationMs * 10) / 10;
    const method = req.method;
    const path = normalizeHttpPath(req);
    const status = res.statusCode;

    this.metrics.record(method, path, roundedDuration);

    const slowThreshold = Number(process.env.SLOW_REQUEST_MS ?? 1000);
    const slowDbThreshold = Number(process.env.SLOW_DB_MS ?? 500);
    const logAll = process.env.LOG_REQUEST_TIMING === '1';
    const { dbDurationMs, dbQueryCount } = getRequestDbStats();
    const slowRequest = durationMs >= slowThreshold;
    const slowDb = dbDurationMs >= slowDbThreshold;

    if (!slowRequest && !slowDb && !logAll) {
      return;
    }

    const correlationId =
      req.correlationId ??
      (typeof req.headers[CORRELATION_ID_HEADER] === 'string'
        ? req.headers[CORRELATION_ID_HEADER]
        : undefined);

    const contentLength = res.getHeader('content-length');
    const responseBytes =
      typeof contentLength === 'string' || typeof contentLength === 'number'
        ? contentLength
        : '-';

    const payload: HttpPerformanceLogPayload = {
      type: 'http_request',
      method,
      path,
      status,
      durationMs: roundedDuration,
      dbDurationMs,
      dbQueryCount,
      responseBytes,
      correlationId,
    };

    const line = JSON.stringify(payload);
    if (slowRequest || slowDb) {
      this.logger.warn(line);
    } else {
      this.logger.log(line);
    }
  }
}