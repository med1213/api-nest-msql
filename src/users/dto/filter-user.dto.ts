import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class FilterUserDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Filter users by name (partial match, case-insensitive)',
    example: 'john',
  })
  @IsOptional()
  @IsString({ message: 'Name filter must be a string' })
  name?: string;

  @ApiPropertyOptional({
    description: 'Filter users by email (partial match, case-insensitive)',
    example: 'example.com',
  })
  @IsOptional()
  @IsString({ message: 'Email filter must be a string' })
  email?: string;
}
