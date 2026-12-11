import { type InviteTeamMemberRequest, type UpdateTeamMemberRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface TeamMemberView {
    readonly id: string;
    readonly userId: string;
    readonly email: string;
    readonly role: string;
    readonly status: string;
    readonly outletStatus: string | null;
    readonly createdAt: string;
}
export declare class TeamService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private assertTeamManage;
    listMembers(tenant: TenantContext): Promise<readonly TeamMemberView[]>;
    /**
     * Invites an existing or new email into the organization + active outlet with a granular RBAC role (T36, T42).
     * Never logs or exposes credentials/tokens.
     */
    inviteMember(tenant: TenantContext, input: InviteTeamMemberRequest, correlationId?: string): Promise<TeamMemberView>;
    /**
     * Updates a member's role and/or status while enforcing Last-Owner protection (SDD §4)
     * and revoking active sessions on privilege change or suspension.
     */
    updateMember(tenant: TenantContext, membershipId: bigint, input: UpdateTeamMemberRequest, correlationId?: string): Promise<TeamMemberView>;
}
//# sourceMappingURL=team.service.d.ts.map