import { type ApproveCorrectionRequest, type CreateCorrectionRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { CorrectionsService } from "./corrections.service";
export declare class CorrectionsController {
    private readonly correctionsService;
    constructor(correctionsService: CorrectionsService);
    listRequests(req: AuthenticatedRequest): Promise<{
        items: readonly import("./corrections.service").CorrectionRequestView[];
    }>;
    createRequest(req: AuthenticatedRequest, body: CreateCorrectionRequest): Promise<import("./corrections.service").CreateCorrectionRequestResult>;
    approveRequest(req: AuthenticatedRequest, rawId: string, idempotencyKey: string | undefined, body: ApproveCorrectionRequest): Promise<import("./corrections.service").ApproveCorrectionRequestResult>;
}
//# sourceMappingURL=corrections.controller.d.ts.map