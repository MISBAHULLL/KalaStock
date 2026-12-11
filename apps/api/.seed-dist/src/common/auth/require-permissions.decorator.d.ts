import type { Permission } from "./permissions";
export declare const REQUIRED_PERMISSIONS_KEY = "kalastock:required_permissions";
/**
 * Declares backend permissions required to execute a controller or route handler.
 */
export declare const RequirePermissions: (...permissions: Permission[]) => import("@nestjs/common").CustomDecorator<string>;
//# sourceMappingURL=require-permissions.decorator.d.ts.map