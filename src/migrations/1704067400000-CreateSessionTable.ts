import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class CreateSessionTable1704067400000 implements MigrationInterface {
  name = 'CreateSessionTable1704067400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create sessions table
    await queryRunner.createTable(
      new Table({
        name: 'sessions',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'userId',
            type: 'int',
            isNullable: false,
            comment: 'Foreign key to users table',
          },
          {
            name: 'sessionId',
            type: 'varchar',
            length: '36',
            isNullable: false,
            isUnique: true,
            comment: 'UUID for session identification',
          },
          {
            name: 'refreshTokenHash',
            type: 'varchar',
            length: '255',
            isNullable: false,
            comment: 'bcrypt hashed refresh token',
          },
          {
            name: 'ipAddress',
            type: 'varchar',
            length: '45',
            isNullable: true,
            comment: 'Client IP address (supports IPv6)',
          },
          {
            name: 'userAgent',
            type: 'text',
            isNullable: true,
            comment: 'Client user agent string',
          },
          {
            name: 'deviceType',
            type: 'varchar',
            length: '50',
            isNullable: true,
            comment: 'Device type (mobile, desktop, tablet)',
          },
          {
            name: 'expiresAt',
            type: 'datetime',
            isNullable: false,
            comment: 'Session expiration timestamp',
          },
          {
            name: 'isRevoked',
            type: 'boolean',
            default: false,
            isNullable: false,
            comment: 'Whether the session has been revoked',
          },
          {
            name: 'revokedAt',
            type: 'datetime',
            isNullable: true,
            comment: 'Timestamp when session was revoked',
          },
          {
            name: 'lastActivityAt',
            type: 'datetime',
            isNullable: false,
            comment: 'Timestamp of last session activity',
          },
          {
            name: 'createdAt',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updatedAt',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create foreign key relationship to users table
    await queryRunner.createForeignKey('sessions', new TableForeignKey({
      columnNames: ['userId'],
      referencedTableName: 'users',
      referencedColumnNames: ['id'],
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
      name: 'FK_sessions_userId',
    }));

    // Create indexes for performance
    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_userId',
      columnNames: ['userId'],
    }));

    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_sessionId',
      columnNames: ['sessionId'],
    }));

    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_expiresAt',
      columnNames: ['expiresAt'],
    }));

    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_isRevoked',
      columnNames: ['isRevoked'],
    }));

    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_lastActivityAt',
      columnNames: ['lastActivityAt'],
    }));

    // Composite index for active sessions cleanup
    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_active_cleanup',
      columnNames: ['isRevoked', 'expiresAt'],
    }));

    // Composite index for user session management
    await queryRunner.createIndex('sessions', new TableIndex({
      name: 'IDX_sessions_user_active',
      columnNames: ['userId', 'isRevoked', 'expiresAt'],
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes first
    await queryRunner.dropIndex('sessions', 'IDX_sessions_user_active');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_active_cleanup');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_lastActivityAt');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_isRevoked');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_expiresAt');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_sessionId');
    await queryRunner.dropIndex('sessions', 'IDX_sessions_userId');

    // Drop foreign key
    await queryRunner.dropForeignKey('sessions', 'FK_sessions_userId');

    // Drop the table
    await queryRunner.dropTable('sessions');
  }
}