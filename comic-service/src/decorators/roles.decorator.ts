import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../common/enums';

export const ROLES_KEY = 'admin_roles';

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
