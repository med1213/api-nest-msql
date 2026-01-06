import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

export class AddAuthenticationFieldsToUser1704067300000 implements MigrationInterface {
  name = 'AddAuthenticationFieldsToUser1704067300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add authentication fields to users table
    await queryRunner.addColumns('users', [
      new TableColumn({
        name: 'password',
        type: 'varchar',
        length: '255',
        isNullable: false,
        comment: 'bcrypt hashed password',
      }),
      new TableColumn({
        name: 'isActive',
        type: 'boolean',
        default: true,
        isNullable: false,
        comment: 'Whether the user account is active',
      }),
      new TableColumn({
        name: 'lastLoginAt',
        type: 'datetime',
        isNullable: true,
        comment: 'Timestamp of last successful login',
      }),
      new TableColumn({
        name: 'loginAttempts',
        type: 'int',
        default: 0,
        isNullable: false,
        comment: 'Number of consecutive failed login attempts',
      }),
      new TableColumn({
        name: 'lockedUntil',
        type: 'datetime',
        isNullable: true,
        comment: 'Account lock expiration timestamp',
      }),
    ]);

    // Create indexes for performance
    await queryRunner.createIndex('users', new TableIndex({
      name: 'IDX_users_isActive',
      columnNames: ['isActive'],
    }));

    await queryRunner.createIndex('users', new TableIndex({
      name: 'IDX_users_lastLoginAt',
      columnNames: ['lastLoginAt'],
    }));

    await queryRunner.createIndex('users', new TableIndex({
      name: 'IDX_users_lockedUntil',
      columnNames: ['lockedUntil'],
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes first
    await queryRunner.dropIndex('users', 'IDX_users_lockedUntil');
    await queryRunner.dropIndex('users', 'IDX_users_lastLoginAt');
    await queryRunner.dropIndex('users', 'IDX_users_isActive');

    // Drop columns
    await queryRunner.dropColumns('users', [
      'password',
      'isActive',
      'lastLoginAt',
      'loginAttempts',
      'lockedUntil',
    ]);
  }
}