export interface DemoSeedSummaryInput {
    readonly organizationName: string;
    readonly organizationId: string;
    readonly outletName: string;
    readonly outletId: string;
    readonly ownerEmail: string;
    readonly demoPassword: string;
    readonly seededItemsCount: number;
    readonly ledgerConsistent: boolean;
    readonly webUrl?: string;
}
export declare function formatDemoSeedSummary(input: DemoSeedSummaryInput): string;
//# sourceMappingURL=demo-seed-summary.d.ts.map