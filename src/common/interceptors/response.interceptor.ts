import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { instanceToPlain, Transform } from 'class-transformer';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        // Handle null or undefined responses
        if (data === null || data === undefined) {
          return data;
        }

        // Transform the response data
        return this.transformResponse(data);
      }),
    );
  }

  private transformResponse(data: any): any {
    // Handle arrays
    if (Array.isArray(data)) {
      return data.map((item) => this.transformItem(item));
    }

    // Handle objects with data property (pagination responses)
    if (data && typeof data === 'object' && 'data' in data) {
      return {
        ...data,
        data: Array.isArray(data.data)
          ? data.data.map((item) => this.transformItem(item))
          : this.transformItem(data.data),
      };
    }

    // Handle single objects
    return this.transformItem(data);
  }

  private transformItem(item: any): any {
    if (!item || typeof item !== 'object') {
      return item;
    }

    // Use class-transformer to convert to plain object and apply transformations
    const transformed = instanceToPlain(item, {
      excludeExtraneousValues: true,
      exposeDefaultValues: true,
    });

    // Ensure dates are in ISO 8601 format
    return this.formatDates(transformed);
  }

  private formatDates(obj: any): any {
    if (!obj || typeof obj !== 'object') {
      return obj;
    }

    const result = { ...obj };

    // Format date fields to ISO 8601
    Object.keys(result).forEach((key) => {
      const value = result[key];

      if (value instanceof Date) {
        result[key] = value.toISOString();
      } else if (typeof value === 'string' && this.isDateString(value)) {
        // Ensure consistent ISO format for date strings
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          result[key] = date.toISOString();
        }
      } else if (Array.isArray(value)) {
        result[key] = value.map((item) => this.formatDates(item));
      } else if (value && typeof value === 'object') {
        result[key] = this.formatDates(value);
      }
    });

    return result;
  }

  private isDateString(value: string): boolean {
    // Check if string looks like a date (basic check)
    const dateRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
    return dateRegex.test(value);
  }
}
