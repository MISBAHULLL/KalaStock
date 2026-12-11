import { type CreateWasteRecordRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { WasteService } from "./waste.service";
export declare class WasteController {
    private readonly wasteService;
    constructor(wasteService: WasteService);
    listWasteRecords(req: AuthenticatedRequest): Promise<{
        items: readonly import("./waste.service").WasteRecordView[];
    }>;
    postWasteRecord(req: AuthenticatedRequest, idempotencyKey: string | undefined, body: CreateWasteRecordRequest): Promise<import("./waste.service").PostWasteRecordResult>;
}
//# sourceMappingURL=waste.controller.d.ts.map