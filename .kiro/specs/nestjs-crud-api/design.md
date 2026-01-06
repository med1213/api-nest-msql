# Design Document: NestJS CRUD API

## Overview

This design outlines a RESTful API built with NestJS framework that provides comprehensive CRUD operations with MariaDB database integration and automatic OpenAPI documentation generation through Swagger. The architecture follows NestJS best practices with modular design, dependency injection, and TypeORM for database operations.

## Architecture

The application follows a layered architecture pattern:

```
┌─────────────────┐
│   Controllers   │ ← HTTP endpoints, validation, Swagger decorators
├─────────────────┤
│    Services     │ ← Business logic, CRUD operations
├─────────────────┤
│  Repositories   │ ← Data access layer (TypeORM)
├─────────────────┤
│   Database      │ ← MariaDB
└─────────────────┘
```

**Key Architectural Principles:**

- Separation of concerns through layered architecture
- Dependency injection for loose coupling
- DTO (Data Transfer Objects) for request/response validation
- Entity-based data modeling with TypeORM
- Automatic API documentation generation

## Components and Interfaces

### 1. Database Configuration Module

**Purpose:** Manages MariaDB connection and TypeORM configuration

```typescript
interface DatabaseConfig {
  type: 'mariadb';
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  entities: string[];
  synchronize: boolean;
  logging: boolean;
}
```

### 2. Entity Model

**Purpose:** Defines database schema and data structure

```typescript
interface BaseEntity {
  id: number;
  createdAt: Date;
  updatedAt: Date;
}

interface UserEntity extends BaseEntity {
  name: string;
  email: string;
  age?: number;
}
```

### 3. Data Transfer Objects (DTOs)

**Purpose:** Request validation and response formatting

```typescript
interface CreateUserDto {
  name: string;
  email: string;
  age?: number;
}

interface UpdateUserDto {
  name?: string;
  email?: string;
  age?: number;
}

interface PaginationDto {
  page: number;
  limit: number;
}
```

### 4. CRUD Service Interface

**Purpose:** Business logic for CRUD operations

```typescript
interface CrudService<T, CreateDto, UpdateDto> {
  create(createDto: CreateDto): Promise<T>;
  findAll(pagination: PaginationDto): Promise<{ data: T[]; total: number }>;
  findOne(id: number): Promise<T>;
  update(id: number, updateDto: UpdateDto): Promise<T>;
  remove(id: number): Promise<void>;
}
```

### 5. Controller Interface

**Purpose:** HTTP endpoint definitions with Swagger decorators

```typescript
interface CrudController<T, CreateDto, UpdateDto> {
  create(createDto: CreateDto): Promise<T>;
  findAll(query: PaginationDto): Promise<{ data: T[]; total: number }>;
  findOne(id: string): Promise<T>;
  update(id: string, updateDto: UpdateDto): Promise<T>;
  remove(id: string): Promise<{ message: string }>;
}
```

### 6. Swagger Configuration

**Purpose:** OpenAPI documentation setup and configuration

```typescript
interface SwaggerConfig {
  title: string;
  description: string;
  version: string;
  tags: string[];
  servers: Array<{ url: string; description: string }>;
}
```

## Data Models

### User Entity Schema

```typescript
@Entity('users')
class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ nullable: true })
  age: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

### Database Relationships

- **Primary Keys:** Auto-incrementing integers
- **Unique Constraints:** Email field must be unique
- **Nullable Fields:** Age is optional
- **Timestamps:** Automatic creation and update tracking

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

Based on the prework analysis, I've identified properties that can be tested across multiple inputs and examples that test specific scenarios. After reviewing for redundancy, here are the consolidated correctness properties:

### Core CRUD Properties

**Property 1: Valid entity creation persistence**
_For any_ valid entity data, creating the entity should result in it being immediately retrievable from the database with a generated ID
**Validates: Requirements 3.1, 3.3, 3.4**

**Property 2: Invalid data rejection**
_For any_ invalid entity data (missing required fields or constraint violations), creation and update operations should return 400 status with structured validation errors
**Validates: Requirements 2.2, 2.3, 3.2, 5.3**

**Property 3: Entity retrieval consistency**
_For any_ existing entity ID, retrieving the entity should return the complete entity data, and for any non-existent ID, should return 404 status
**Validates: Requirements 4.2, 5.2, 6.2**

**Property 4: Update operation correctness**
_For any_ valid update data and existing entity, the update should modify only the specified fields, automatically update the modification timestamp, and return the updated entity
**Validates: Requirements 5.1, 5.4**

**Property 5: Deletion operation completeness**
_For any_ existing entity, deletion should remove it from the database permanently and return 204 status, making it no longer retrievable
**Validates: Requirements 6.1, 6.3**

### Pagination and Filtering Properties

**Property 6: Pagination boundary compliance**
_For any_ valid pagination parameters (page and limit), the returned results should contain exactly the requested number of items (or fewer if at the end) and include total count metadata
**Validates: Requirements 4.1, 4.3**

**Property 7: Filter result accuracy**
_For any_ filtering criteria, all returned entities should match the filter conditions and no matching entities should be excluded
**Validates: Requirements 4.4**

### Database and Connection Properties

**Property 8: Connection pooling efficiency**
_For any_ sequence of concurrent database operations, the system should handle them using connection pooling without connection exhaustion or failures
**Validates: Requirements 1.3**

### Response Formatting Properties

**Property 9: JSON serialization consistency**
_For any_ API response containing entities, the data should be valid JSON with ISO 8601 formatted dates and consistent field naming conventions
**Validates: Requirements 9.1, 9.3, 9.4**

**Property 10: Sensitive data exclusion**
_For any_ entity response, sensitive internal fields should never be included in the serialized output
**Validates: Requirements 9.2**

**Property 11: Error response structure**
_For any_ error condition (validation, database, or unexpected errors), the response should include error codes, timestamps, and appropriate HTTP status codes without exposing internal system details
**Validates: Requirements 8.1, 8.2, 8.3, 8.4**

### Documentation Properties

**Property 12: Swagger documentation completeness**
_For any_ defined API endpoint, the generated OpenAPI specification should include complete request/response schemas and examples
**Validates: Requirements 7.3, 7.4**

## Error Handling

The application implements comprehensive error handling with consistent response formats:

### Error Response Structure

```typescript
interface ErrorResponse {
  statusCode: number;
  message: string | string[];
  error: string;
  timestamp: string;
  path: string;
  errorCode?: string;
}
```

### Error Categories

1. **Validation Errors (400)**
   - Missing required fields
   - Invalid data formats
   - Constraint violations

2. **Not Found Errors (404)**
   - Non-existent entity IDs
   - Invalid endpoints

3. **Database Errors (500)**
   - Connection failures
   - Constraint violations
   - Transaction failures

4. **Unexpected Errors (500)**
   - Unhandled exceptions
   - System failures

### Error Handling Strategy

- **Global Exception Filter:** Catches all unhandled exceptions
- **Validation Pipes:** Automatically validate DTOs
- **Custom Exception Classes:** Specific error types for different scenarios
- **Logging:** All errors logged with appropriate detail levels
- **Security:** Internal details never exposed to clients

## Testing Strategy

The testing approach combines unit tests for specific scenarios and property-based tests for universal behaviors:

### Unit Testing

- **Controllers:** Test HTTP endpoint behavior with specific inputs
- **Services:** Test business logic with known data sets
- **Integration:** Test database operations with test database
- **Error Scenarios:** Test specific error conditions and edge cases

### Property-Based Testing

- **Framework:** Using `@fast-check/jest` for TypeScript/NestJS
- **Test Configuration:** Minimum 100 iterations per property test
- **Coverage:** Each correctness property implemented as a property-based test
- **Generators:** Smart data generators that create valid and invalid test data

### Test Organization

```
src/
├── users/
│   ├── users.controller.spec.ts     # Unit tests
│   ├── users.service.spec.ts        # Unit tests
│   ├── users.property.spec.ts       # Property-based tests
│   └── users.integration.spec.ts    # Integration tests
```

### Property Test Examples

Each property test will be tagged with its corresponding design property:

```typescript
// Feature: nestjs-crud-api, Property 1: Valid entity creation persistence
it('should persist any valid entity and make it retrievable', () => {
  fc.assert(
    fc.property(validUserGenerator, async (userData) => {
      const created = await service.create(userData);
      const retrieved = await service.findOne(created.id);
      expect(retrieved).toEqual(created);
    }),
  );
});
```

### Testing Dependencies

- **Jest:** Primary testing framework
- **@fast-check/jest:** Property-based testing library
- **Supertest:** HTTP endpoint testing
- **Test Database:** Separate MariaDB instance for testing
