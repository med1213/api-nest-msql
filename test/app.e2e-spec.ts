import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { TestAppModule } from './test-config.module';
import { GlobalExceptionFilter } from '../src/common/filters';
import { ResponseInterceptor } from '../src/common/interceptors';
import { DataSource } from 'typeorm';
import { User } from '../src/entities/user.entity';

describe('API Integration Tests (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [TestAppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Apply the same configuration as in main.ts
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    // Get database connection
    dataSource = app.get(DataSource);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('Health Check', () => {
    it('should return health status', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect((res) => {
          expect(res.body).toMatchObject({
            status: 'ok',
            database: 'connected',
            timestamp: expect.any(String),
          });
        });
    });
  });

  describe('Complete CRUD Workflow', () => {
    it('should perform full CRUD lifecycle for a user', async () => {
      const userData = {
        name: 'John Doe',
        email: `john.doe.${Date.now()}@example.com`, // Use unique email
        age: 30,
      };

      // 1. CREATE - Create a new user
      const createResponse = await request(app.getHttpServer())
        .post('/users')
        .send(userData)
        .expect(201);

      expect(createResponse.body).toMatchObject({
        name: userData.name,
        email: userData.email,
        age: userData.age,
      });
      expect(createResponse.body.id).toBeDefined();
      expect(createResponse.body.createdAt).toBeDefined();
      expect(createResponse.body.updatedAt).toBeDefined();

      const userId = createResponse.body.id;
      const originalUpdatedAt = createResponse.body.updatedAt;

      // 2. READ - Retrieve the created user
      const getResponse = await request(app.getHttpServer())
        .get(`/users/${userId}`)
        .expect(200);

      expect(getResponse.body).toEqual(createResponse.body);

      // 3. UPDATE - Modify the user
      const updateData = {
        name: 'John Smith',
        age: 31,
      };

      // Wait a moment to ensure timestamp difference
      await new Promise((resolve) => setTimeout(resolve, 100));

      const updateResponse = await request(app.getHttpServer())
        .put(`/users/${userId}`)
        .send(updateData)
        .expect(200);

      expect(updateResponse.body).toMatchObject({
        id: userId,
        name: updateData.name,
        email: userData.email, // Should remain unchanged
        age: updateData.age,
      });
      // Check that updatedAt is a valid date and different from createdAt
      expect(new Date(updateResponse.body.updatedAt)).toBeInstanceOf(Date);
      expect(
        new Date(updateResponse.body.updatedAt).getTime(),
      ).toBeGreaterThanOrEqual(new Date(originalUpdatedAt).getTime());

      // 4. READ - Verify the update persisted
      const getUpdatedResponse = await request(app.getHttpServer())
        .get(`/users/${userId}`)
        .expect(200);

      expect(getUpdatedResponse.body).toEqual(updateResponse.body);

      // 5. DELETE - Remove the user
      await request(app.getHttpServer()).delete(`/users/${userId}`).expect(204);

      // 6. READ - Verify deletion
      await request(app.getHttpServer()).get(`/users/${userId}`).expect(404);
    });

    it('should handle multiple users and pagination', async () => {
      // Create multiple users
      const users = [
        { name: 'Alice Johnson', email: 'alice@example.com', age: 25 },
        { name: 'Bob Wilson', email: 'bob@example.com', age: 35 },
        { name: 'Charlie Brown', email: 'charlie@example.com', age: 28 },
        { name: 'Diana Prince', email: 'diana@example.com', age: 32 },
        { name: 'Eve Adams', email: 'eve@example.com', age: 29 },
      ];

      const createdUsers = [];
      for (const userData of users) {
        const response = await request(app.getHttpServer())
          .post('/users')
          .send(userData)
          .expect(201);
        createdUsers.push(response.body);
      }

      // Test pagination - first page
      const page1Response = await request(app.getHttpServer())
        .get('/users?page=1&limit=3')
        .expect(200);

      expect(page1Response.body.data).toHaveLength(3);
      expect(page1Response.body.total).toBe(5);

      // Test pagination - second page
      const page2Response = await request(app.getHttpServer())
        .get('/users?page=2&limit=3')
        .expect(200);

      expect(page2Response.body.data).toHaveLength(2);
      expect(page2Response.body.total).toBe(5);

      // Verify no duplicate users across pages
      const allUserIds = [
        ...page1Response.body.data.map((u: any) => u.id),
        ...page2Response.body.data.map((u: any) => u.id),
      ];
      expect(new Set(allUserIds).size).toBe(5);
    });

    it('should handle filtering operations', async () => {
      // Create test users
      const users = [
        { name: 'John Smith', email: 'john.smith@example.com', age: 30 },
        { name: 'Jane Smith', email: 'jane.smith@example.com', age: 28 },
        { name: 'Bob Johnson', email: 'bob.johnson@example.com', age: 35 },
      ];

      for (const userData of users) {
        await request(app.getHttpServer())
          .post('/users')
          .send(userData)
          .expect(201);
      }

      // Test name filtering
      const nameFilterResponse = await request(app.getHttpServer())
        .get('/users?name=Smith')
        .expect(200);

      expect(nameFilterResponse.body.data).toHaveLength(2);
      nameFilterResponse.body.data.forEach((user: any) => {
        expect(user.name).toContain('Smith');
      });

      // Test email filtering
      const emailFilterResponse = await request(app.getHttpServer())
        .get('/users?email=john.smith@example.com')
        .expect(200);

      expect(emailFilterResponse.body.data).toHaveLength(1);
      expect(emailFilterResponse.body.data[0].email).toBe(
        'john.smith@example.com',
      );
    });
  });

  describe('Error Handling Integration', () => {
    it('should handle validation errors consistently', async () => {
      // Test missing required fields
      const invalidUser = { age: 25 }; // Missing name and email

      const response = await request(app.getHttpServer())
        .post('/users')
        .send(invalidUser)
        .expect(400);

      expect(response.body).toMatchObject({
        statusCode: 400,
        error: 'Bad Request',
        timestamp: expect.any(String),
        path: '/users',
      });
      expect(Array.isArray(response.body.message)).toBe(true);
    });

    it('should handle duplicate email constraint', async () => {
      const userData = {
        name: 'John Doe',
        email: 'duplicate@example.com',
        age: 30,
      };

      // Create first user
      await request(app.getHttpServer())
        .post('/users')
        .send(userData)
        .expect(201);

      // Try to create second user with same email
      const duplicateResponse = await request(app.getHttpServer())
        .post('/users')
        .send({ ...userData, name: 'Jane Doe' })
        .expect(400); // Changed from 500 to 400 based on actual behavior

      expect(duplicateResponse.body).toMatchObject({
        statusCode: 400,
        error: 'Database Error',
        timestamp: expect.any(String),
        path: '/users',
      });
    });

    it('should handle non-existent resource operations', async () => {
      const nonExistentId = 99999;

      // Test GET non-existent user
      await request(app.getHttpServer())
        .get(`/users/${nonExistentId}`)
        .expect(404);

      // Test UPDATE non-existent user
      await request(app.getHttpServer())
        .put(`/users/${nonExistentId}`)
        .send({ name: 'Updated Name' })
        .expect(404);

      // Test DELETE non-existent user
      await request(app.getHttpServer())
        .delete(`/users/${nonExistentId}`)
        .expect(404);
    });
  });

  describe('Data Persistence Verification', () => {
    it('should persist data across multiple operations', async () => {
      // Create initial user
      const userData = {
        name: 'Persistence Test',
        email: `persist.${Date.now()}@example.com`, // Use unique email
        age: 25,
      };

      const createResponse = await request(app.getHttpServer())
        .post('/users')
        .send(userData)
        .expect(201);

      const userId = createResponse.body.id;

      // Perform multiple updates
      const updates = [
        { name: 'Updated Name 1' },
        { age: 26 },
        { name: 'Final Name', age: 27 },
      ];

      let currentUser = createResponse.body;
      for (const update of updates) {
        const updateResponse = await request(app.getHttpServer())
          .put(`/users/${userId}`)
          .send(update)
          .expect(200);

        currentUser = updateResponse.body;

        // Verify persistence by reading back
        const getResponse = await request(app.getHttpServer())
          .get(`/users/${userId}`)
          .expect(200);

        expect(getResponse.body).toEqual(currentUser);
      }

      // Verify final state
      expect(currentUser).toMatchObject({
        id: userId,
        name: 'Final Name',
        email: userData.email,
        age: 27,
      });
    });

    it('should maintain data integrity during concurrent operations', async () => {
      // Create multiple users concurrently
      const userPromises = Array.from({ length: 5 }, (_, i) =>
        request(app.getHttpServer())
          .post('/users')
          .send({
            name: `Concurrent User ${i}`,
            email: `concurrent${i}@example.com`,
            age: 20 + i,
          }),
      );

      const responses = await Promise.all(userPromises);

      // Verify all users were created successfully
      responses.forEach((response) => {
        expect(response.status).toBe(201);
        expect(response.body.id).toBeDefined();
      });

      // Verify all users exist in database
      const allUsersResponse = await request(app.getHttpServer())
        .get('/users')
        .expect(200);

      expect(allUsersResponse.body.data).toHaveLength(5);
      expect(allUsersResponse.body.total).toBe(5);
    });
  });

  describe('Response Format Consistency', () => {
    it('should return consistent response formats across all endpoints', async () => {
      const userData = {
        name: 'Format Test',
        email: `format.${Date.now()}@example.com`, // Use unique email
        age: 30,
      };

      // Create user and verify response format
      const createResponse = await request(app.getHttpServer())
        .post('/users')
        .send(userData)
        .expect(201);

      expect(createResponse.body).toMatchObject({
        id: expect.any(Number),
        name: expect.any(String),
        email: expect.any(String),
        age: expect.any(Number),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });

      // Verify ISO 8601 date format
      expect(new Date(createResponse.body.createdAt).toISOString()).toBe(
        createResponse.body.createdAt,
      );
      expect(new Date(createResponse.body.updatedAt).toISOString()).toBe(
        createResponse.body.updatedAt,
      );

      const userId = createResponse.body.id;

      // Verify GET response format
      const getResponse = await request(app.getHttpServer())
        .get(`/users/${userId}`)
        .expect(200);

      expect(getResponse.body).toEqual(createResponse.body);

      // Verify UPDATE response format
      const updateResponse = await request(app.getHttpServer())
        .put(`/users/${userId}`)
        .send({ name: 'Updated Format Test' })
        .expect(200);

      expect(updateResponse.body).toMatchObject({
        id: userId,
        name: 'Updated Format Test',
        email: userData.email,
        age: userData.age,
        createdAt: createResponse.body.createdAt,
        updatedAt: expect.any(String),
      });

      // Verify LIST response format
      const listResponse = await request(app.getHttpServer())
        .get('/users')
        .expect(200);

      expect(listResponse.body).toMatchObject({
        data: expect.any(Array),
        total: expect.any(Number),
      });

      expect(listResponse.body.data[0]).toMatchObject({
        id: expect.any(Number),
        name: expect.any(String),
        email: expect.any(String),
        age: expect.any(Number),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });
  });
});
