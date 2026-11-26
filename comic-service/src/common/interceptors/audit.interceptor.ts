import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { AuditLogService } from '../../services/audit-log.service';

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
const SENSITIVE_FIELDS = ['password', 'token', 'newPassword', 'oldPassword'];

/** 自动记录管理后台的所有写操作（读操作不记录） */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly auditLogService: AuditLogService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const path: string = (request.originalUrl || request.url || '').split(
      '?',
    )[0];
    const user = request.user;

    if (
      !WRITE_METHODS.includes(request.method) ||
      !path.startsWith('/api/admin') ||
      !user
    ) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(() => {
        const body = this.sanitize(request.body);
        void this.auditLogService
          .record({
            operatorId: user.id,
            operatorName: user.username,
            action: `${request.method} ${request.route?.path ?? path}`,
            resourceId:
              request.params?.id ??
              request.params?.comicId ??
              body?.id ??
              undefined,
            before: undefined,
            after: body ? JSON.stringify(body).slice(0, 4000) : undefined,
            ip: request.ip,
            userAgent: (request.headers?.['user-agent'] || '').slice(0, 255),
          })
          .catch(() => undefined);
      }),
    );
  }

  private sanitize(body: unknown): Record<string, unknown> | null {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return null;
    }
    const copy: Record<string, unknown> = {
      ...(body as Record<string, unknown>),
    };
    for (const field of SENSITIVE_FIELDS) {
      if (field in copy) {
        copy[field] = '***';
      }
    }
    return copy;
  }
}
