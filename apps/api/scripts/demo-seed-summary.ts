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

export function formatDemoSeedSummary(input: DemoSeedSummaryInput): string {
  const url = input.webUrl ?? "http://localhost:3000/login";
  const ledgerLabel = input.ledgerConsistent ? "KONSISTEN (PASS)" : "MISMATCH (PERIKSA!)";

  return [
    "=== KalaStock Demo Seed Siap ===",
    `Organisasi : ${input.organizationName} (ID: ${input.organizationId})`,
    `Outlet     : ${input.outletName} (ID: ${input.outletId})`,
    `Owner Login: ${input.ownerEmail} / ${input.demoPassword}`,
    `Total Item : ${input.seededItemsCount}`,
    `Ledger T40 : ${ledgerLabel}`,
    `Buka Web   : ${url}`,
  ].join("\n");
}
