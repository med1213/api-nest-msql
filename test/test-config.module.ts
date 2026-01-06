import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from '../src/users/users.module';
import { AuthModule } from '../src/auth/auth.module';
import { HealthController } from '../src/health/health.controller';
import { User } from '../src/entities/user.entity';
import { Session } from '../src/entities/session.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: `:memory:`,
      entities: [User, Session],
      synchronize: true,
      logging: false,
      dropSchema: true, // Drop schema on each connection
    }),
    AuthModule,
    UsersModule,
  ],
  controllers: [HealthController],
})
export class TestAppModule {}
