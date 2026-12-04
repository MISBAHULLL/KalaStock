import { SetMetadata } from "@nestjs/common";
import type { Permission } from "./permissions";

export const REQUIRED_PERMISSIONS_KEY = "kalastock:required_permissions";

/**
 * Declares backend permissions required to execute a controller or route handler.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);
