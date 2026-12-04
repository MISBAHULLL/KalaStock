import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ERROR_CODES } from "@kalastock/contracts";
import { DomainException } from "../errors/domain.exception";
import { hasRequiredPermissions, type Permission } from "./permissions";
import { REQUIRED_PERMISSIONS_KEY } from "./require-permissions.decorator";
import type { AuthenticatedRequest } from "./tenant-context.types";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.tenantContext) {
      throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }

    if (!hasRequiredPermissions(req.tenantContext.permissions, requiredPermissions)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Anda tidak memiliki izin untuk aksi ini.",
      );
    }

    return true;
  }
}
