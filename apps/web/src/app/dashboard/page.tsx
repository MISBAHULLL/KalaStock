"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatIdrFromDecimalString, formatQuantityWithUnit } from "@kalastock/ui";
import {
  AlertBanner,
  EmptyState,
  MetricCard,
  SectionCard,
  StatusBadge,
} from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";
import {
  summarizeInventoryDashboard,
  type InventoryBalanceRow,
} from "../../lib/workspace-helpers";

interface ReconciliationReport {
  readonly checkedItems: number;
  readonly isConsistent: boolean;
  readonly discrepancies: readonly unknown[];
}

interface AnomalyRow {
  readonly id: string;
  readonly itemName: string;
  readonly deficitStatus: string;
  readonly costStatus: string;
  readonly investigationStatus: string;
}

export default function DashboardPage() {
  const [balances, setBalances] = useState<readonly InventoryBalanceRow[]>([]);
  const [recon, setRecon] = useState<ReconciliationReport | null>(null);
  const [openAnomalies, setOpenAnomalies] = useState<readonly AnomalyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [balRes, reconRes, anomRes] = await Promise.all([
          apiFetch<{ items: InventoryBalanceRow[] }>("/inventory/balances?limit=200"),
          apiFetch<ReconciliationReport>("/inventory/reconcile"),
          apiFetch<{ items: AnomalyRow[] }>("/anomalies?investigationStatus=OPEN"),
        ]);
        if (!active) return;
        setBalances(balRes.items);
        setRecon(reconRes);
        setOpenAnomalies(anomRes.items);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? `${err.message} (${err.code})`
            : "Gagal memuat ringkasan dashboard. Pastikan Anda sudah masuk dan memilih outlet.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const summary = summarizeInventoryDashboard(balances);

  return (
    <WorkspaceShell
      pageTitle="Dashboard Operasional"
      subtitle="Ringkasan stok positif, defisit negatif, anomali terbuka, dan status konsistensi ledger"
    >
      {error ? (
        <AlertBanner tone="danger" title="Tidak dapat memuat data outlet">
          {error}{" "}
          <Link href="/login" style={{ textDecoration: "underline", fontWeight: 700 }}>
            Masuk ulang
          </Link>
        </AlertBanner>
      ) : null}

      {recon && !recon.isConsistent ? (
        <AlertBanner tone="danger" title="Peringatan Rekonsiliasi Ledger (T40)">
          Terdeteksi {recon.discrepancies.length} ketidaksesuaian antara ledger dan saldo proyeksi.
          Sistem tidak melakukan auto-repair diam-diam; periksa halaman Stok &amp; Mutasi.
        </AlertBanner>
      ) : null}

      {openAnomalies.length > 0 ? (
        <AlertBanner tone="warning" title={`${openAnomalies.length} Anomali Stok Negatif Perlu Investigasi`}>
          Penjualan dengan stok negatif tetap berhasil dicatat, namun membutuhkan tindak lanjut di{" "}
          <Link href="/anomalies" style={{ textDecoration: "underline", fontWeight: 700 }}>
            Pusat Anomali
          </Link>
          .
        </AlertBanner>
      ) : null}

      <section className="ks-grid-metrics" aria-label="Metrik utama persediaan">
        <MetricCard
          label="Nilai Stok Positif"
          value={
            loading
              ? "Memuat..."
              : summary.positiveStockValue !== null
                ? formatIdrFromDecimalString(summary.positiveStockValue)
                : "Akses biaya terbatas"
          }
          helper={`${summary.positiveItemCount} item dengan saldo positif`}
          tone="success"
        />
        <MetricCard
          label="Nilai Defisit Negatif"
          value={
            loading
              ? "Memuat..."
              : summary.negativeDeficitValue !== null
                ? formatIdrFromDecimalString(summary.negativeDeficitValue)
                : "Akses biaya terbatas"
          }
          helper={`${summary.negativeItemCount} item sedang minus (terpisah dari stok positif)`}
          tone={summary.negativeItemCount > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Item Stok Rendah / Kosong"
          value={loading ? "..." : String(summary.lowStockItemCount)}
          helper={`Dari total ${summary.totalItems} item STOCKED`}
          tone={summary.lowStockItemCount > 0 ? "warning" : "neutral"}
        />
        <MetricCard
          label="Konsistensi Ledger"
          value={loading ? "..." : recon?.isConsistent ? "Konsisten 100%" : "Perlu Tinjauan"}
          helper={recon ? `${recon.checkedItems} item diverifikasi terhadap stock_movements` : "Menunggu data"}
          tone={recon?.isConsistent ? "success" : "warning"}
        />
      </section>

      <SectionCard
        title="Aksi Cepat Operasional"
        description="Alur utama harian dari penerimaan barang hingga opname dan rekonsiliasi"
      >
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Link href="/purchasing" className="ks-btn ks-btn-primary">
            + Input Pembelian / Saldo Awal
          </Link>
          <Link href="/recipes" className="ks-btn ks-btn-lavender">
            Resep &amp; Preview HPP
          </Link>
          <Link href="/production" className="ks-btn ks-btn-secondary">
            Catat Produksi Batch
          </Link>
          <Link href="/sales" className="ks-btn ks-btn-secondary">
            Catat Penjualan Manual
          </Link>
          <Link href="/imports" className="ks-btn ks-btn-secondary">
            Impor CSV POS
          </Link>
          <Link href="/reconciliation" className="ks-btn ks-btn-secondary">
            Waste &amp; Stock Opname
          </Link>
        </div>
      </SectionCard>

      <SectionCard
        title="Saldo Persediaan Terkini"
        description="Menampilkan kuantitas satuan dasar dan status stok (biaya otomatis disembunyikan untuk role tanpa izin cost.read)"
      >
        {loading ? (
          <p className="ks-helper">Memuat saldo persediaan...</p>
        ) : balances.length === 0 ? (
          <EmptyState
            title="Belum ada item stok terdaftar"
            description="Tambahkan bahan baku di Katalog Bahan & Menu lalu input Saldo Awal atau Pembelian."
          />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Nama Item</th>
                  <th>Saldo Fisik</th>
                  <th>WMA Aktual</th>
                  <th>Nilai Buku</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {balances.slice(0, 15).map((row) => {
                  const isNeg = row.currentQty.startsWith("-");
                  return (
                    <tr key={row.id}>
                      <td className="ks-tabular">{row.sku}</td>
                      <td><strong>{row.name}</strong></td>
                      <td className="ks-tabular">{formatQuantityWithUnit(row.currentQty, row.baseUnit)}</td>
                      <td className="ks-tabular">
                        {row.avgUnitCost !== undefined
                          ? formatIdrFromDecimalString(row.avgUnitCost)
                          : "—"}
                      </td>
                      <td className="ks-tabular">
                        {row.signedBookValue !== undefined
                          ? formatIdrFromDecimalString(row.signedBookValue)
                          : "—"}
                      </td>
                      <td>
                        <StatusBadge status={isNeg ? "OPEN" : "FINAL"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </WorkspaceShell>
  );
}
