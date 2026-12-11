export interface DailyDigestPayload {
    readonly outletName: string;
    readonly timezone: string;
    readonly businessDate: string;
    readonly lowStockCount: number;
    readonly negativeStockCount: number;
    readonly openAnomalyCount: number;
    readonly provisionalSalesCount: number;
    readonly uncostedSalesCount: number;
    readonly lastImportAt: string | null;
}
export declare function formatDailyDigestTelegramText(payload: DailyDigestPayload): string;
//# sourceMappingURL=digest-formatter.d.ts.map