/**
 * 数据库里沿用小写字符串值，保证与存量数据（role='user'）兼容。
 */
export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
  SUPER_ADMIN = 'super_admin',
  OPERATOR = 'operator',
  VIEWER = 'viewer',
}

/** 可登录管理后台的角色 */
export const ADMIN_ROLES: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.OPERATOR,
  UserRole.VIEWER,
];

/** 拥有写权限的角色（VIEWER 只读） */
export const ADMIN_WRITE_ROLES: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.OPERATOR,
];

/** 仅超级管理员可执行的敏感操作 */
export const SUPER_ADMIN_ROLES: UserRole[] = [UserRole.SUPER_ADMIN];

export enum UserStatus {
  ACTIVE = 'active',
  DISABLED = 'disabled',
}

export enum ComicStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  OFFLINE = 'offline',
}

export enum ReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}
