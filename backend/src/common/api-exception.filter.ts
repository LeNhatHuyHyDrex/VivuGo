import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId = request.requestId ?? randomUUID();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const message =
      status >= 500 ? 'Internal server error.' : this.extractMessage(exceptionResponse);

    response.status(status).json({
      error: {
        code: status >= 500 ? 'INTERNAL_ERROR' : this.codeForStatus(status),
        message,
        details: [],
        request_id: requestId,
        retryable: status >= 500 || status === 429,
        timestamp: new Date().toISOString(),
      },
    });
  }

  private extractMessage(value: string | object | undefined): string {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object' && 'message' in value) {
      const message = value.message;
      return Array.isArray(message) ? 'Request validation failed.' : String(message);
    }
    return 'Request failed.';
  }

  private codeForStatus(status: number): string {
    const codes: Record<number, string> = {
      400: 'INVALID_REQUEST',
      401: 'AUTH_REQUIRED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'STATE_CONFLICT',
      429: 'RATE_LIMITED',
    };
    return codes[status] ?? 'REQUEST_FAILED';
  }
}
