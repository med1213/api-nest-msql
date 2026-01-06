import { ResponseInterceptor } from './response.interceptor';
import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of } from 'rxjs';
import { User } from '../../entities/user.entity';

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor;
  let mockExecutionContext: ExecutionContext;
  let mockCallHandler: CallHandler;

  beforeEach(() => {
    interceptor = new ResponseInterceptor();
    mockExecutionContext = {} as ExecutionContext;
    mockCallHandler = {
      handle: jest.fn(),
    };
  });

  it('should be defined', () => {
    expect(interceptor).toBeDefined();
  });

  it('should format dates to ISO 8601 format', (done) => {
    const testDate = new Date('2024-01-01T12:00:00.000Z');
    const mockUser = {
      id: 1,
      name: 'John Doe',
      email: 'john@example.com',
      age: 25,
      createdAt: testDate,
      updatedAt: testDate,
    };

    mockCallHandler.handle = jest.fn(() => of(mockUser));

    interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
      next: (result) => {
        expect(result.createdAt).toBe('2024-01-01T12:00:00.000Z');
        expect(result.updatedAt).toBe('2024-01-01T12:00:00.000Z');
        done();
      },
    });
  });

  it('should handle pagination responses correctly', (done) => {
    const testDate = new Date('2024-01-01T12:00:00.000Z');
    const mockResponse = {
      data: [
        {
          id: 1,
          name: 'John Doe',
          email: 'john@example.com',
          age: 25,
          createdAt: testDate,
          updatedAt: testDate,
        },
      ],
      total: 1,
    };

    mockCallHandler.handle = jest.fn(() => of(mockResponse));

    interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
      next: (result) => {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].createdAt).toBe('2024-01-01T12:00:00.000Z');
        expect(result.total).toBe(1);
        done();
      },
    });
  });

  it('should handle null and undefined responses', (done) => {
    mockCallHandler.handle = jest.fn(() => of(null));

    interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
      next: (result) => {
        expect(result).toBeNull();
        done();
      },
    });
  });

  it('should handle array responses', (done) => {
    const testDate = new Date('2024-01-01T12:00:00.000Z');
    const mockUsers = [
      {
        id: 1,
        name: 'John Doe',
        email: 'john@example.com',
        age: 25,
        createdAt: testDate,
        updatedAt: testDate,
      },
    ];

    mockCallHandler.handle = jest.fn(() => of(mockUsers));

    interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
      next: (result) => {
        expect(Array.isArray(result)).toBe(true);
        expect(result[0].createdAt).toBe('2024-01-01T12:00:00.000Z');
        done();
      },
    });
  });
});
