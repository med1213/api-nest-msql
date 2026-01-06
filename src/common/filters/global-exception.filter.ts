import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

export interface ErrorResponse {
  statusCode: number;
  message: string | string[];
  error: string;
  timestamp: string;
  path: string;
  errorCode?: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let message: string | string[];
    let error: string;
    let errorCode: string | undefined;

    if (exception instanceof HttpException) {
      // Handle HTTP exceptions (validation errors, etc.)
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const responseObj = exceptionResponse as any;
        message = responseObj.message || exception.message;
        error = responseObj.error || exception.name;
      } else {
        message = exception.message;
        error = exception.name;
      }
    } else if (exception instanceof QueryFailedError) {
      // Handle database errors
      status = HttpStatus.BAD_REQUEST;

      // Check for specific database constraint violations
      const dbError = exception as any;
      if (dbError.code === 'ER_DUP_ENTRY') {
        message = 'Duplicate entry detected. This record already exists.';
        error = 'Duplicate Entry';
        errorCode = 'DUPLICATE_ENTRY';
      } else if (dbError.code === 'ER_NO_REFERENCED_ROW_2') {
        message = 'Referenced record does not exist.';
        error = 'Foreign Key Constraint';
        errorCode = 'FOREIGN_KEY_VIOLATION';
      } else {
        message = 'Database operation failed.';
        error = 'Database Error';
        errorCode = 'DATABASE_ERROR';
      }

      // Log the actual database error for debugging (without exposing to client)
      this.logger.error(
        `Database error: ${exception.message}`,
        exception.stack,
      );
    } else {
      // Handle unexpected errors
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal server error occurred.';
      error = 'Internal Server Error';
      errorCode = 'INTERNAL_ERROR';

      // Log the full error for debugging
      this.logger.error(
        `Unexpected error: ${exception}`,
        exception instanceof Error ? exception.stack : '',
      );
    }

    const errorResponse: ErrorResponse = {
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
      path: request.url,
      ...(errorCode && { errorCode }),
    };

    // Log the error response (excluding sensitive information)
    this.logger.error(
      `HTTP ${status} Error: ${JSON.stringify({
        path: request.url,
        method: request.method,
        statusCode: status,
        error,
        errorCode,
      })}`,
    );

    response.status(status).json(errorResponse);
  }
}
