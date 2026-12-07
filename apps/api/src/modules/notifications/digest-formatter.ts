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

export function formatDailyDigestTelegramText(payload: DailyDigestPayload): string {
  return [
    `[KalaStock Digest] ${payload.outletName} (${payload.businessDate})`,
    `Stok rendah: ${payload.lowStockCount} item`,
    `Stok negatif: ${payload.negativeStockCount} item`,
    `Anomali terbuka: ${payload.openAnomalyCount}`,
    `Penjualan provisional/uncosted: ${payload.provisionalSalesCount} / ${payload.uncostedSalesCount}`,
    `Impor POS terakhir: ${payload.lastImportAt ?? "Belum ada"}`,
  ].join("\n");
}
