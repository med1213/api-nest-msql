import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  Query,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PaginationDto } from '../common/dto/pagination.dto';
import { FilterUserDto } from './dto/filter-user.dto';
import { User } from '../entities/user.entity';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Public()
  @ApiOperation({
    summary: 'Create a new user',
    description:
      'Creates a new user with the provided data. Email must be unique. This endpoint is public for registration purposes.',
  })
  @ApiBody({
    type: CreateUserDto,
    description: 'User data for creation',
    examples: {
      example1: {
        summary: 'Complete user data',
        value: {
          name: 'John Doe',
          email: 'john.doe@example.com',
          age: 25,
        },
      },
      example2: {
        summary: 'User without age',
        value: {
          name: 'Jane Smith',
          email: 'jane.smith@example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'User successfully created',
    type: User,
    example: {
      id: 1,
      name: 'John Doe',
      email: 'john.doe@example.com',
      age: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error or duplicate email',
    example: {
      statusCode: 400,
      message: ['Email must be a valid email address'],
      error: 'Bad Request',
    },
  })
  async create(@Body() createUserDto: CreateUserDto): Promise<User> {
    return this.usersService.create(createUserDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all users with pagination and filtering',
    description:
      'Retrieves a paginated list of users with optional filtering by name and email. Results are ordered by creation date (newest first). Requires authentication.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (1-based)',
    example: 1,
    schema: { minimum: 1, default: 1 },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of items per page',
    example: 10,
    schema: { minimum: 1, maximum: 100, default: 10 },
  })
  @ApiQuery({
    name: 'name',
    required: false,
    type: String,
    description: 'Filter users by name (partial match, case-insensitive)',
    example: 'john',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    type: String,
    description: 'Filter users by email (partial match, case-insensitive)',
    example: 'example.com',
  })
  @ApiResponse({
    status: 200,
    description: 'Users retrieved successfully',
    example: {
      data: [
        {
          id: 1,
          name: 'John Doe',
          email: 'john.doe@example.com',
          age: 25,
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
      ],
      total: 1,
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Authentication required',
    example: {
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid pagination or filter parameters',
    example: {
      statusCode: 400,
      message: ['Page must be at least 1'],
      error: 'Bad Request',
    },
  })
  async findAll(
    @Query() filterDto: FilterUserDto,
    @Req() request: Request,
  ): Promise<{ data: User[]; total: number }> {
    // User context is available in request.user (set by JwtAuthGuard)
    return this.usersService.findAll(filterDto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get user by ID',
    description: 'Retrieves a single user by their unique ID. Requires authentication.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'User ID',
    example: 1,
  })
  @ApiResponse({
    status: 200,
    description: 'User found and returned successfully',
    type: User,
    example: {
      id: 1,
      name: 'John Doe',
      email: 'john.doe@example.com',
      age: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Authentication required',
    example: {
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiResponse({
    status: 404,
    description: 'User not found',
    example: {
      statusCode: 404,
      message: 'User with ID 1 not found',
      error: 'Not Found',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid ID parameter',
    example: {
      statusCode: 400,
      message: 'Validation failed (numeric string is expected)',
      error: 'Bad Request',
    },
  })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: Request,
  ): Promise<User> {
    // User context is available in request.user (set by JwtAuthGuard)
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update user by ID',
    description:
      'Updates an existing user with the provided data. Only provided fields will be updated. Requires authentication.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'User ID',
    example: 1,
  })
  @ApiBody({
    type: UpdateUserDto,
    description: 'User data for update (all fields optional)',
    examples: {
      example1: {
        summary: 'Update name only',
        value: {
          name: 'John Smith',
        },
      },
      example2: {
        summary: 'Update multiple fields',
        value: {
          name: 'Jane Doe',
          age: 30,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'User updated successfully',
    type: User,
    example: {
      id: 1,
      name: 'John Smith',
      email: 'john.doe@example.com',
      age: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T12:00:00.000Z',
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Authentication required',
    example: {
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiResponse({
    status: 404,
    description: 'User not found',
    example: {
      statusCode: 404,
      message: 'User with ID 1 not found',
      error: 'Not Found',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error or invalid ID',
    example: {
      statusCode: 400,
      message: ['Email must be a valid email address'],
      error: 'Bad Request',
    },
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @Req() request: Request,
  ): Promise<User> {
    // User context is available in request.user (set by JwtAuthGuard)
    return this.usersService.update(id, updateUserDto);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Replace user by ID',
    description:
      'Replaces an existing user with the provided data. This is a full replacement operation. Requires authentication.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'User ID',
    example: 1,
  })
  @ApiBody({
    type: UpdateUserDto,
    description: 'User data for replacement',
    examples: {
      example1: {
        summary: 'Replace user data',
        value: {
          name: 'John Smith',
          email: 'john.smith@example.com',
          age: 30,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'User replaced successfully',
    type: User,
    example: {
      id: 1,
      name: 'John Smith',
      email: 'john.smith@example.com',
      age: 30,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T12:00:00.000Z',
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Authentication required',
    example: {
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiResponse({
    status: 404,
    description: 'User not found',
    example: {
      statusCode: 404,
      message: 'User with ID 1 not found',
      error: 'Not Found',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error or invalid ID',
    example: {
      statusCode: 400,
      message: ['Email must be a valid email address'],
      error: 'Bad Request',
    },
  })
  async replace(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @Req() request: Request,
  ): Promise<User> {
    // User context is available in request.user (set by JwtAuthGuard)
    return this.usersService.update(id, updateUserDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete user by ID',
    description: 'Deletes an existing user by their unique ID. Requires authentication.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'User ID',
    example: 1,
  })
  @ApiResponse({
    status: 204,
    description: 'User deleted successfully (no content returned)',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Authentication required',
    example: {
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    },
  })
  @ApiResponse({
    status: 404,
    description: 'User not found',
    example: {
      statusCode: 404,
      message: 'User with ID 1 not found',
      error: 'Not Found',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid ID parameter',
    example: {
      statusCode: 400,
      message: 'Validation failed (numeric string is expected)',
      error: 'Bad Request',
    },
  })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: Request,
  ): Promise<void> {
    // User context is available in request.user (set by JwtAuthGuard)
    return this.usersService.remove(id);
  }
}
