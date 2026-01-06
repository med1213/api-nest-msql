import { ApiProperty } from '@nestjs/swagger';
import { UserProfile } from './user-profile.dto';

export class AuthResponse {
  @ApiProperty({
    description: 'User profile information',
    type: UserProfile,
  })
  user: UserProfile;

  @ApiProperty({
    description: 'Response message',
    example: 'Login successful',
  })
  message: string;

  constructor(user: UserProfile, message: string) {
    this.user = user;
    this.message = message;
  }
}