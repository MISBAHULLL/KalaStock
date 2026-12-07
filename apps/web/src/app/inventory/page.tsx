"use client";

import { useEffect, useState } from "react";
import { formatIdrFromDecimalString, formatQuantityWithUnit } from "@kalastock/ui";
import { AlertBanner, EmptyState, SectionCard, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";
import type { InventoryBalanceRow } from "../../lib/workspace-helpers";

interface MovementRow {
  readonly id: string;
  readonly itemId: string;
  readonly sku?: string;
  readonly movementType: string;
  readonly qtyDelta: string;
  readonly balanceAfter: string;
  readonly valueDelta?: string;
  readonly costStatus: string;
  readonly sequence: string;
  readonly effectiveAt: string;
}

export default function InventoryPage() {
  const [balances, setBalances] = useState<readonly InventoryBalanceRow[]>([]);
  const [movements, setMovements] = useState<readonly MovementRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [bRes, mRes] = await Promise.all([
          apiFetch<{ items: InventoryBalanceRow[] }>("/inventory/balances?limit=100"),
          apiFetch<{ items: MovementRow[] }>("/inventory/movements?limit=50"),
        ]);
        setBalances(bRes.items);
        setMovements(mRes.items);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : "Gagal memuat data persediaan.");
      }
    }
    void load();
  }, []);

  return (
    <WorkspaceShell
      pageTitle="Stok & Kartu Mutasi Ledger"
      subtitle="Proyeksi saldo aktual dan histori ledger append-only (tidak dapat diubah atau dihapus)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

      <SectionCard title={`Saldo Outlet (${balances.length})`}>
        {balances.length === 0 ? (
          <EmptyState title="Belum ada saldo stok" description="Catat saldo awal atau pembelian untuk melihat proyeksi stok." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Nama</th>
                  <th>Qty</th>
                  <th>WMA</th>
                  <th>Nilai Buku</th>
                  <th>Versi</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td className="ks-tabular">{b.sku}</td>
                    <td><strong>{b.name}</strong></td>
                    <td className="ks-tabular">{formatQuantityWithUnit(b.currentQty, b.baseUnit)}</td>
                    <td className="ks-tabular">{b.avgUnitCost !== undefined ? formatIdrFromDecimalString(b.avgUnitCost) : "—"}</td>
                    <td className="ks-tabular">{b.signedBookValue !== undefined ? formatIdrFromDecimalString(b.signedBookValue) : "—"}</td>
                    <td className="ks-tabular">v{b.version}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title={`Riwayat Mutasi Ledger Terbaru (${movements.length})`}>
        {movements.length === 0 ? (
          <EmptyState title="Belum ada mutasi stok" description="Setiap pembelian, produksi, penjualan, waste, dan opname akan tercatat di sini." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Item</th>
                  <th>Jenis Mutasi</th>
                  <th>Delta Qty</th>
                  <th>Saldo Akhir</th>
                  <th>Delta Nilai</th>
                  <th>Status Biaya</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="ks-tabular">#{m.sequence}</td>
                    <td className="ks-tabular">{m.sku ?? `Item #${m.itemId}`}</td>
                    <td>{m.movementType}</td>
                    <td className="ks-tabular">{m.qtyDelta}</td>
                    <td className="ks-tabular">{m.balanceAfter}</td>
                    <td className="ks-tabular">{m.valueDelta !== undefined ? formatIdrFromDecimalString(m.valueDelta) : "—"}</td>
                    <td><StatusBadge status={m.costStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </WorkspaceShell>
  );
}
