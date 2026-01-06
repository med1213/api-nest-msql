import { Expose } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserProfile {
  @ApiProperty({
    description: 'User unique identifier',
    example: 1,
  })

  id: number;

  @ApiProperty({
    description: 'User email address',
    example: 'john.doe@example.com',
  })

  email: string;

  @ApiProperty({
    description: 'User full name',
    example: 'John Doe',
  })

  name: string;

  @ApiPropertyOptional({
    description: 'User age',
    example: 30,
  })

  age?: number;

  @ApiProperty({
    description: 'Whether the user account is active',
    example: true,
  })

  isActive: boolean;

  @ApiPropertyOptional({
    description: 'Last login timestamp',
    example: '2024-01-01T12:00:00.000Z',
  })

  lastLoginAt?: Date;

  @ApiProperty({
    description: 'Account creation timestamp',
    example: '2024-01-01T00:00:00.000Z',
  })

  createdAt: Date;

  @ApiProperty({
    description: 'Last update timestamp',
    example: '2024-01-01T12:00:00.000Z',
  })

  updatedAt: Date;

  constructor(partial: Partial<UserProfile>) {
    Object.assign(this, partial);
  }
}