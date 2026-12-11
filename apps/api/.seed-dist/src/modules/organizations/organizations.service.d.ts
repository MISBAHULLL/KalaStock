import { type CreateOrganizationRequest } from "@kalastock/contracts";
import { ORG_ROLES, type OrgRole, type Permission } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface UserWorkspaceOption {
    readonly organizationId: string;
    readonly organizationName: string;
    readonly outletId: string;
    readonly outletName: string;
    readonly role: OrgRole;
}
export interface OnboardingWorkspaceResult {
    readonly organizationId: string;
    readonly outletId: string;
    readonly role: OrgRole;
}
export interface WorkspaceProfileResponse {
    readonly organization: {
        readonly id: string;
        readonly name: string;
        readonly currency: string;
        readonly status: string;
    };
    readonly outlet: {
        readonly id: string;
        readonly name: string;
        readonly timezone: string;
        readonly status: string;
    };
    readonly role: OrgRole;
    readonly permissions: readonly Permission[];
}
export declare class OrganizationsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createOrganization(userId: bigint, input: CreateOrganizationRequest): Promise<OnboardingWorkspaceResult>;
    listUserWorkspaces(userId: bigint): Promise<readonly UserWorkspaceOption[]>;
    getWorkspace(tenant: TenantContext): Promise<WorkspaceProfileResponse>;
}
export { ORG_ROLES };
//# sourceMappingURL=organizations.service.d.ts.map