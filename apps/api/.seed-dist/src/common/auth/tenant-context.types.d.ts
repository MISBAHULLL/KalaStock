import type { HttpRequestWithId } from "../http/request-id.middleware";
import type { OrgRole, Permission } from "./permissions";
export interface AuthenticatedUser {
    readonly userId: bigint;
    readonly email: string;
    readonly sessionId: bigint;
}
export interface TenantContext {
    readonly userId: bigint;
    readonly organizationId: bigint;
    readonly outletId: bigint;
    readonly role: OrgRole;
    readonly permissions: ReadonlySet<Permission>;
}
export interface AuthenticatedRequest extends HttpRequestWithId {
    authUser?: AuthenticatedUser;
    tenantContext?: TenantContext;
}
//# sourceMappingURL=tenant-context.types.d.ts.map