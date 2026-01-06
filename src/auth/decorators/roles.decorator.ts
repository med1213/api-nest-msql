import { SetMetadata } from '@nestjs/common';

/**
 * Decorator to specify required roles for route access
 * Usage: @Roles('admin', 'user')
 * @param roles - Array of role names required to access the route
 */
export const Roles = (...roles: string[]) => SetMetadata('roles', roles);