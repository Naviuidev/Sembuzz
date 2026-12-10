import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';
import { normalizeHttpPath } from '../performance/http-path.util';

@Catch()
export class HttpExceptionLoggingFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpException');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { correlationId?: string }>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const correlationId =
      req.correlationId ??
      (typeof req.headers[CORRELATION_ID_HEADER] === 'string'
        ? req.headers[CORRELATION_ID_HEADER]
        : undefined);

    const path = normalizeHttpPath(req);
    const isProd = process.env.NODE_ENV === 'production';

    let body: string | object = 'Internal server error';
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      body = typeof response === 'string' ? response : response;
    }

    if (status >= 500) {
      const message = exception instanceof Error ? exception.message : String(exception);
      this.logger.error(
        JSON.stringify({
          type: 'http_exception',
          method: req.method,
          path,
          status,
          correlationId,
          message: isProd ? message.slice(0, 200) : message,
        }),
      );
    }

    const payload =
      typeof body === 'object' && body !== null
        ? { ...body, correlationId }
        : { message: body, correlationId };

    if (!res.headersSent) {
      res.status(status).json(payload);
    }
  }
}