import { type InviteTeamMemberRequest, type UpdateTeamMemberRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { AuditLogsService } from "./audit-logs.service";
import { TeamService } from "./team.service";
interface CsvHttpResponse {
    setHeader(name: string, value: string): unknown;
    status(code: number): {
        send(body: string): unknown;
    };
}
export declare class TeamController {
    private readonly teamService;
    constructor(teamService: TeamService);
    listMembers(req: AuthenticatedRequest): Promise<{
        items: readonly import("./team.service").TeamMemberView[];
    }>;
    inviteMember(req: AuthenticatedRequest, body: InviteTeamMemberRequest): Promise<import("./team.service").TeamMemberView>;
    updateMember(req: AuthenticatedRequest, rawId: string, body: UpdateTeamMemberRequest): Promise<import("./team.service").TeamMemberView>;
}
export declare class AuditLogsController {
    private readonly auditLogsService;
    constructor(auditLogsService: AuditLogsService);
    listAuditLogs(req: AuthenticatedRequest, rawQuery: Record<string, unknown>): Promise<import("@kalastock/contracts").CursorPage<import("./audit-logs.service").AuditLogView>>;
    exportAuditLogs(req: AuthenticatedRequest, rawQuery: Record<string, unknown>, res: CsvHttpResponse): Promise<void>;
}
export {};
//# sourceMappingURL=team.controller.d.ts.map