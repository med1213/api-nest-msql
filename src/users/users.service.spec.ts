import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { UsersService } from './users.service';
import { User } from '../entities/user.entity';
import { FilterUserDto } from './dto/filter-user.dto';

describe('UsersService', () => {
  let service: UsersService;
  let repository: Repository<User>;
  let queryBuilder: SelectQueryBuilder<User>;

  beforeEach(async () => {
    // Mock query builder
    queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn(),
    } as any;

    // Mock repository
    const mockRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    repository = module.get<Repository<User>>(getRepositoryToken(User));
  });

  describe('findAll with filtering', () => {
    it('should apply name filter when provided', async () => {
      const filterDto: FilterUserDto = {
        page: 1,
        limit: 10,
        name: 'john',
      };

      const mockUsers = [
        { id: 1, name: 'John Doe', email: 'john@example.com', age: 25 },
      ];

      (queryBuilder.getManyAndCount as jest.Mock).mockResolvedValue([
        mockUsers,
        1,
      ]);

      await service.findAll(filterDto);

      expect(repository.createQueryBuilder).toHaveBeenCalledWith('user');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'LOWER(user.name) LIKE LOWER(:name)',
        { name: '%john%' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'user.createdAt',
        'DESC',
      );
    });

    it('should apply email filter when provided', async () => {
      const filterDto: FilterUserDto = {
        page: 1,
        limit: 10,
        email: 'example.com',
      };

      const mockUsers = [
        { id: 1, name: 'John Doe', email: 'john@example.com', age: 25 },
      ];

      (queryBuilder.getManyAndCount as jest.Mock).mockResolvedValue([
        mockUsers,
        1,
      ]);

      await service.findAll(filterDto);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'LOWER(user.email) LIKE LOWER(:email)',
        { email: '%example.com%' },
      );
    });

    it('should apply both name and email filters when provided', async () => {
      const filterDto: FilterUserDto = {
        page: 1,
        limit: 10,
        name: 'john',
        email: 'example.com',
      };

      const mockUsers = [
        { id: 1, name: 'John Doe', email: 'john@example.com', age: 25 },
      ];

      (queryBuilder.getManyAndCount as jest.Mock).mockResolvedValue([
        mockUsers,
        1,
      ]);

      await service.findAll(filterDto);

      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(2);
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'LOWER(user.name) LIKE LOWER(:name)',
        { name: '%john%' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'LOWER(user.email) LIKE LOWER(:email)',
        { email: '%example.com%' },
      );
    });

    it('should not apply filters when none are provided', async () => {
      const filterDto: FilterUserDto = {
        page: 1,
        limit: 10,
      };

      const mockUsers = [
        { id: 1, name: 'John Doe', email: 'john@example.com', age: 25 },
      ];

      (queryBuilder.getManyAndCount as jest.Mock).mockResolvedValue([
        mockUsers,
        1,
      ]);

      await service.findAll(filterDto);

      expect(queryBuilder.andWhere).not.toHaveBeenCalled();
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'user.createdAt',
        'DESC',
      );
    });
  });
});
