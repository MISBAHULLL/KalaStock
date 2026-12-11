"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDailyDigestTelegramText = formatDailyDigestTelegramText;
function formatDailyDigestTelegramText(payload) {
    return [
        `[KalaStock Digest] ${payload.outletName} (${payload.businessDate})`,
        `Stok rendah: ${payload.lowStockCount} item`,
        `Stok negatif: ${payload.negativeStockCount} item`,
        `Anomali terbuka: ${payload.openAnomalyCount}`,
        `Penjualan provisional/uncosted: ${payload.provisionalSalesCount} / ${payload.uncostedSalesCount}`,
        `Impor POS terakhir: ${payload.lastImportAt ?? "Belum ada"}`,
    ].join("\n");
}
//# sourceMappingURL=digest-formatter.js.map