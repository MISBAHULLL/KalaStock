import { type CreateOrganizationRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { OrganizationsService } from "./organizations.service";
export declare class OrganizationsController {
    private readonly organizationsService;
    constructor(organizationsService: OrganizationsService);
    createOrganization(req: AuthenticatedRequest, body: CreateOrganizationRequest): Promise<import("./organizations.service").OnboardingWorkspaceResult>;
    listMyWorkspaces(req: AuthenticatedRequest): Promise<{
        items: readonly import("./organizations.service").UserWorkspaceOption[];
    }>;
    getWorkspace(req: AuthenticatedRequest): Promise<import("./organizations.service").WorkspaceProfileResponse>;
}
//# sourceMappingURL=organizations.controller.d.ts.map