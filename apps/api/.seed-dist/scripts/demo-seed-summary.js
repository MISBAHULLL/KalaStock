"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDemoSeedSummary = formatDemoSeedSummary;
function formatDemoSeedSummary(input) {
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
//# sourceMappingURL=demo-seed-summary.js.map