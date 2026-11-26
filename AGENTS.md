# AGENTS.md

This file provides guidance to AI coding agents working in this repository.

## Project Overview

A comic reader application with three parts:
- **comic-native**: React Native mobile app (reader frontend)
- **comic-service**: NestJS API service (backend with MySQL)
- **comic-admin**: React + Ant Design web admin console (manages users, comics, review, settings via `/api/admin/*`)

**Package manager**: pnpm workspace (root `pnpm-workspace.yaml` + single `pnpm-lock.yaml`). Install once at repo root with `pnpm install`. Prefer `pnpm --filter <pkg> <script>` from root, or run scripts inside a package directory.

## Build, Lint, and Test Commands

### Root (workspace)

```bash
pnpm install              # install all packages
pnpm dev:service          # comic-service start:dev
pnpm dev:admin            # comic-admin vite
pnpm dev:native           # comic-native metro
pnpm package:release      # admin build + sync + service build
pnpm lint | type-check | test   # run across packages
```

### Frontend (comic-native)

```bash
# From repo root:
pnpm --filter comic-native start     # Metro
pnpm --filter comic-native android
pnpm --filter comic-native ios
pnpm --filter comic-native lint
pnpm --filter comic-native type-check
pnpm --filter comic-native test
```

### Admin (comic-admin)

```bash
pnpm --filter comic-admin dev        # Vite http://localhost:5173
pnpm --filter comic-admin lint
pnpm --filter comic-admin type-check
pnpm --filter comic-admin build
```

### Backend (comic-service)

```bash
pnpm --filter comic-service start:dev
pnpm --filter comic-service build
pnpm --filter comic-service start:prod

# Production packaging (admin SPA + service in one process)
pnpm package:release                 # from repo root
pnpm --filter comic-service sync:admin

pnpm --filter comic-service lint
pnpm --filter comic-service format
pnpm --filter comic-service test
pnpm --filter comic-service test:watch
pnpm --filter comic-service test:cov
pnpm --filter comic-service test:e2e

# Run a single test file (from comic-service/)
pnpm test -- path/to/file.spec.ts

# Database migrations (from comic-service/)
pnpm migration:generate --name=MigrationName
pnpm migration:run
pnpm migration:revert
pnpm seed:admin
```

## Code Style Guidelines

### Formatting

Both projects use Prettier with these settings:
- Single quotes
- Trailing commas (all)
- Frontend: `arrowParens: 'avoid'`
- Line endings: auto (LF/CRLF both accepted)

### Imports

**Frontend (comic-native):**
- Use `@/` path alias for `src/` directory
- Group imports: external libs first, then internal modules
```typescript
import axios from 'axios';
import { storage } from '@/utils/storage';
import { StorageKeys, ApiResponse } from '@/types';
```

**Backend (comic-service):**
- Use relative imports within the project
- Group: NestJS imports first, then TypeORM, then local entities/dto
```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Comic } from '../entities/comic.entity';
```

### TypeScript Conventions

- Use explicit return types for public methods
- Use `interface` for data shapes, `type` for unions/intersections
- Prefer `Promise<T>` return types for async methods
- Backend: `noImplicitAny: false` - explicit `any` is allowed
- Backend: `strictNullChecks: true` - handle null cases

### Naming Conventions

- **Files**: kebab-case (`comic.service.ts`, `jwt.strategy.ts`)
- **Entities**: PascalCase class, snake_case table names (`@Entity('comics')`)
- **DTOs**: PascalCase with `Dto` suffix (`CreateComicDto`, `SearchQueryDto`)
- **Services/Controllers**: PascalCase with suffix (`ComicService`, `AuthController`)
- **Variables/functions**: camelCase
- **Constants/Enums**: UPPER_SNAKE_CASE for enum values

### NestJS Patterns

- One module per feature domain (`comic.module.ts`, `auth.module.ts`)
- Controllers handle HTTP, services handle business logic
- Use class-validator decorators on DTO properties
- Use `@InjectRepository()` for TypeORM repositories
- Guards for authentication (`JwtAuthGuard`)
- Global `ValidationPipe` with `transform: true`, `whitelist: true`

### React Native Patterns

- Functional components with hooks
- Class-based services with singleton export (`export const api = new ApiService()`)
- Use AsyncStorage wrapper from `@/utils/storage`
- Navigation types defined in `RootStackParamList`
- API responses wrapped in `ApiResponse<T>` generic type

### Error Handling

**Backend:**
- Throw NestJS exceptions: `NotFoundException`, `ForbiddenException`, etc.
- Use Chinese error messages for user-facing errors
- Let global pipes handle validation errors

**Frontend:**
- API calls return `ApiResponse<T>` with `success`, `data`, `message`, `error` fields
- Handle 401 responses by clearing stored tokens
- Use try/catch for local storage operations

### Database

- Use UUID primary keys (`@PrimaryGeneratedColumn('uuid')`)
- Use `@CreateDateColumn()` and `@UpdateDateColumn()` for timestamps
- Define relations with decorators: `@ManyToOne`, `@OneToMany`
- Use `cascade: true` for child entities
- Manage schema changes via TypeORM migrations

## Project Structure

```
comic-native/src/
  screens/       # Page components
  components/    # Reusable UI components
  services/      # API client and local storage
  utils/         # Helpers (file I/O, storage)
  navigation/    # React Navigation config
  types/         # TypeScript interfaces

comic-admin/src/
  pages/         # Route pages (Dashboard, Comics, Users, Tags, ...)
  layouts/       # AdminLayout shell (menu, header)
  api/           # Axios client, types
  utils/         # Format helpers, hooks

comic-service/src/
  controllers/   # Route handlers
  services/      # Business logic
  entities/      # TypeORM entities
  dto/           # Request/response DTOs
  modules/       # NestJS modules
  guards/        # Auth guards
  utils/         # Strategies (JWT, local)
  config/        # Database config
```

## Environment

- **Monorepo**: pnpm workspace — always `pnpm install` at repo root; lockfile is root `pnpm-lock.yaml`
- Backend runs on port 3000 with `/api` prefix (Swagger docs at `/api/docs`)
- **Production**: admin SPA is served same-origin from Nest at `/` (build output `comic-service/public/admin`, SPA fallback for non-`/api` routes). Package with `pnpm package:release`, then `pnpm --filter comic-service start:prod`. No Docker / separate admin process.
- **Development**: projects run separately — admin Vite on 5173 proxies `/api` + `/uploads` to the backend (`VITE_PROXY_TARGET`)
- Mobile API base URL: configurable in `comic-native/src/config/env.ts` (Android emulator: `http://10.0.2.2:3000/api`)
- MySQL database: `comic_viewer`; schema managed by TypeORM migrations (`pnpm migration:run`), super admin seeded via `pnpm seed:admin`
- JWT tokens stored in AsyncStorage, sent via `Authorization: Bearer <token>`
