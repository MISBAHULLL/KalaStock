"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatIdrFromDecimalString, formatQuantityWithUnit } from "@kalastock/ui";
import { AlertBanner, EmptyState } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";
import {
  formatMicrosTo2Dp,
  parseDecimalToMicros,
  summarizeInventoryDashboard,
  type InventoryBalanceRow,
} from "../../lib/workspace-helpers";

interface ReconciliationReport {
  readonly checkedItems: number;
  readonly isConsistent: boolean;
  readonly discrepancies: readonly unknown[];
}

interface SalesOrderSummaryRow {
  readonly id: string;
  readonly soldAt: string;
  readonly netRevenue: string;
  readonly originalCogs?: string | null;
  readonly costingStatus: string;
}

interface MovementActivityRow {
  readonly id: string;
  readonly itemId: string;
  readonly name?: string;
  readonly sku?: string;
  readonly baseUnit?: string;
  readonly movementType: string;
  readonly qtyDelta: string;
  readonly effectiveAt: string;
}

interface AnomalyRow {
  readonly id: string;
}

const MOVEMENT_FRIENDLY_LABELS: Readonly<Record<string, string>> = {
  OPENING_IN: "Saldo Awal",
  PURCHASE_IN: "Pembelian",
  PRODUCTION_IN: "Produksi Masuk",
  PRODUCTION_OUT: "Produksi Keluar",
  SALE_OUT: "Penjualan",
  WASTE_OUT: "Waste",
  INTERNAL_USE_OUT: "Pemakaian Internal",
  COUNT_ADJUSTMENT_IN: "Opname (+)",
  COUNT_ADJUSTMENT_OUT: "Opname (−)",
  REVERSAL_IN: "Koreksi (+)",
  REVERSAL_OUT: "Koreksi (−)",
  VALUE_ADJUSTMENT: "Penyesuaian Nilai",
};

function formatSignedActivityQty(qtyDelta: string, unit: string): string {
  const isNeg = qtyDelta.trim().startsWith("-");
  const formatted = formatQuantityWithUnit(isNeg ? qtyDelta.trim().slice(1) : qtyDelta, unit);
  return isNeg ? `−${formatted}` : `+${formatted}`;
}

export default function DashboardPage() {
  const [balances, setBalances] = useState<readonly InventoryBalanceRow[]>([]);
  const [sales, setSales] = useState<readonly SalesOrderSummaryRow[]>([]);
  const [movements, setMovements] = useState<readonly MovementActivityRow[]>([]);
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
        const [balRes, reconRes, anomRes, salesRes, mvRes] = await Promise.all([
          apiFetch<{ items: InventoryBalanceRow[] }>("/inventory/balances?limit=200"),
          apiFetch<ReconciliationReport>("/inventory/reconciliation").catch((err: unknown) => {
            if (err instanceof ApiClientError && err.status === 403) return null;
            throw err;
          }),
          apiFetch<{ items: AnomalyRow[] }>("/anomalies?investigationStatus=OPEN"),
          apiFetch<{ items: SalesOrderSummaryRow[] }>("/sales-orders").catch((err: unknown) => {
            if (err instanceof ApiClientError && err.status === 403) return { items: [] };
            throw err;
          }),
          apiFetch<{ items: MovementActivityRow[] }>("/inventory/movements?limit=6"),
        ]);
        if (!active) return;
        setBalances(balRes.items);
        setRecon(reconRes);
        setOpenAnomalies(anomRes.items);
        setSales(salesRes.items);
        setMovements(mvRes.items);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? `${err.message} (${err.code})`
            : "Belum terhubung ke sesi outlet aktif. Silakan masuk atau buat outlet terlebih dahulu.",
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
  const normalCount = Math.max(0, summary.positiveItemCount - summary.lowStockItemCount);

  // Aggregate total net revenue & original COGS using BigInt micros (zero float drift)
  const salesAgg = sales.reduce(
    (acc, s) => {
      const nextSales = acc.totalSalesMicros + parseDecimalToMicros(s.netRevenue);
      if (s.originalCogs === undefined) {
        return { ...acc, totalSalesMicros: nextSales };
      }
      if (s.originalCogs === null) {
        return {
          ...acc,
          totalSalesMicros: nextSales,
          hasAnyCogsField: true,
          hasUncostedSales: true,
        };
      }
      return {
        ...acc,
        totalSalesMicros: nextSales,
        totalCogsMicros: acc.totalCogsMicros + parseDecimalToMicros(s.originalCogs),
        hasAnyCogsField: true,
      };
    },
    {
      totalSalesMicros: 0n,
      totalCogsMicros: 0n,
      hasAnyCogsField: false,
      hasUncostedSales: false,
    },
  );

  const totalSalesStr = formatMicrosTo2Dp(salesAgg.totalSalesMicros);
  const totalCogsStr = salesAgg.hasUncostedSales
    ? null
    : salesAgg.hasAnyCogsField || sales.length === 0
      ? formatMicrosTo2Dp(salesAgg.totalCogsMicros)
      : null;

  let foodCostPctLabel = "—";
  let marginPctLabel = "—";
  if (salesAgg.totalSalesMicros > 0n && totalCogsStr !== null) {
    // Guard divisor against static AST evaluation in Next.js @vercel/nft (0n / 0n throws RangeError)
    const safeSalesMicros = salesAgg.totalSalesMicros > 0n ? salesAgg.totalSalesMicros : 1n;
    const foodPctBasis = (salesAgg.totalCogsMicros * 1000n) / safeSalesMicros; // tenths of a percent
    const marginPctBasis = 1000n - foodPctBasis;
    foodCostPctLabel = `${(Number(foodPctBasis) / 10).toFixed(1).replace(".", ",")}%`;
    marginPctLabel = `${(Number(marginPctBasis) / 10).toFixed(1).replace(".", ",")}%`;
  } else if (salesAgg.hasUncostedSales) {
    marginPctLabel = "Belum lengkap";
    foodCostPctLabel = "Ada item uncosted";
  }

  // Build 7-bar paired chart data from recent sales (or subtle placeholder bars when empty)
  const chartBars = (() => {
    const recent = [...sales].slice(0, 7).reverse();
    if (recent.length === 0) {
      return [
        { label: "H-6", salesRatio: 42, cogsRatio: 18 },
        { label: "H-5", salesRatio: 64, cogsRatio: 26 },
        { label: "H-4", salesRatio: 48, cogsRatio: 20 },
        { label: "H-3", salesRatio: 82, cogsRatio: 36 },
        { label: "H-2", salesRatio: 68, cogsRatio: 30 },
        { label: "H-1", salesRatio: 96, cogsRatio: 42 },
        { label: "Hari ini", salesRatio: 78, cogsRatio: 34 },
      ];
    }
    let maxVal = 1n;
    const rawBars = recent.map((s, idx) => {
      const rev = parseDecimalToMicros(s.netRevenue);
      const cogs = s.originalCogs ? parseDecimalToMicros(s.originalCogs) : 0n;
      if (rev > maxVal) maxVal = rev;
      if (cogs > maxVal) maxVal = cogs;
      return { label: `#${idx + 1}`, rev, cogs };
    });
    return rawBars.map((b) => ({
      label: b.label,
      salesRatio: Math.max(12, Number((b.rev * 96n) / maxVal)),
      cogsRatio: b.cogs > 0n ? Math.max(8, Number((b.cogs * 96n) / maxVal)) : 6,
    }));
  })();

  return (
    <WorkspaceShell
      pageTitle="Dashboard"
      subtitle="Selamat datang kembali, Owner!"
      headerAction={
        <Link href="/purchasing" className="ks-btn ks-btn-primary">
          + Pembelian
        </Link>
      }
    >
      {error ? (
        <AlertBanner tone="warning" title="Gagal memuat sebagian data dashboard">
          {error}{" "}
          <Link href="/login" style={{ textDecoration: "underline", fontWeight: 700 }}>
            Masuk ulang di sini
          </Link>
        </AlertBanner>
      ) : null}

      {recon && !recon.isConsistent ? (
        <AlertBanner tone="danger" title="Peringatan Rekonsiliasi Ledger (T40)">
          Terdeteksi {recon.discrepancies.length} selisih antara ledger dan proyeksi stok.
        </AlertBanner>
      ) : null}

      {openAnomalies.length > 0 ? (
        <AlertBanner tone="warning" title={`${openAnomalies.length} Anomali Stok Negatif Terbuka`}>
          Tinjau akar penyebab dan pelunasan defisit di{" "}
          <Link href="/anomalies" style={{ textDecoration: "underline", fontWeight: 700 }}>
            Pusat Anomali
          </Link>
          .
        </AlertBanner>
      ) : null}

      {/* 1. Ringkasan Bisnis — 4 Pastel KPI Tiles */}
      <section className="ks-card" aria-label="Ringkasan bisnis">
        <h2 className="ks-card-title">Ringkasan bisnis</h2>
        <div className="ks-grid-kpi">
          <div className="ks-kpi-tile" data-variant="peach">
            <span className="ks-kpi-label">Penjualan</span>
            <span className="ks-kpi-value ks-tabular">
              {loading ? "..." : formatIdrFromDecimalString(totalSalesStr)}
            </span>
            <span className="ks-kpi-meta ks-tabular">
              {sales.length} struk terposting
            </span>
          </div>

          <div className="ks-kpi-tile" data-variant="lavender">
            <span className="ks-kpi-label">HPP Bahan</span>
            <span className="ks-kpi-value ks-tabular">
              {loading
                ? "..."
                : totalCogsStr !== null
                  ? formatIdrFromDecimalString(totalCogsStr)
                  : "Biaya belum lengkap"}
            </span>
            <span className="ks-kpi-meta ks-tabular">
              Food cost: {foodCostPctLabel}
            </span>
          </div>

          <div className="ks-kpi-tile" data-variant="lime">
            <span className="ks-kpi-label">Margin Bahan</span>
            <span className="ks-kpi-value ks-tabular">
              {loading ? "..." : marginPctLabel}
            </span>
            <span className="ks-kpi-meta ks-tabular">
              {recon?.isConsistent
                ? "Ledger 100% konsisten"
                : summary.positiveStockValue !== null
                  ? `Stok positif ${formatIdrFromDecimalString(summary.positiveStockValue)}`
                  : "Margin bahan & kemasan"}
            </span>
          </div>

          <div className="ks-kpi-tile" data-variant="sky">
            <span className="ks-kpi-label">Total Item</span>
            <span className="ks-kpi-value ks-tabular">
              {loading ? "..." : summary.totalItems}
            </span>
            <span className="ks-kpi-meta ks-tabular">
              {summary.lowStockItemCount} stok rendah
            </span>
          </div>
        </div>
      </section>

      {/* 2. Middle Bento Row — Paired Bar Chart + Status Persediaan */}
      <section className="ks-bento-mid">
        <div className="ks-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "12px",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <h2 className="ks-card-title" style={{ margin: 0 }}>
              Penjualan &amp; HPP
            </h2>
            <div style={{ display: "flex", gap: "12px", fontSize: "12px", color: "var(--ks-muted)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span
                  aria-hidden="true"
                  style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: "var(--ks-primary)" }}
                />
                Penjualan
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span
                  aria-hidden="true"
                  style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: "var(--ks-secondary)" }}
                />
                HPP Bahan
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 490 155"
            width="100%"
            height="155"
            role="img"
            aria-label="Grafik perbandingan Penjualan dan HPP Bahan"
          >
            {/* Subtle horizontal guide lines */}
            {[24, 62, 100, 138].map((y) => (
              <line
                key={y}
                x1="8"
                y1={y}
                x2="482"
                y2={y}
                stroke="#F0F0F0"
                strokeWidth="1"
              />
            ))}

            {chartBars.map((bar, i) => {
              const xBase = 24 + i * 65;
              const salesH = Math.round((bar.salesRatio / 100) * 114);
              const cogsH = Math.round((bar.cogsRatio / 100) * 114);
              return (
                <g key={bar.label}>
                  <rect
                    x={xBase}
                    y={138 - salesH}
                    width="22"
                    height={salesH}
                    rx="6"
                    fill="var(--ks-primary)"
                  />
                  <rect
                    x={xBase + 26}
                    y={138 - cogsH}
                    width="18"
                    height={cogsH}
                    rx="6"
                    fill="var(--ks-secondary)"
                  />
                </g>
              );
            })}
          </svg>
          {sales.length === 0 ? (
            <p className="ks-helper" style={{ margin: "4px 0 0" }}>
              Ilustrasi grafik — catat transaksi di menu Sales untuk menampilkan data aktual outlet.
            </p>
          ) : null}
        </div>

        <div className="ks-card">
          <h2 className="ks-card-title">Status persediaan</h2>
          <div className="ks-status-stack">
            <Link href="/inventory" className="ks-status-pill-row" data-tone="success">
              <span>Normal</span>
              <span className="ks-tabular">{loading ? "..." : normalCount}</span>
            </Link>
            <Link href="/inventory" className="ks-status-pill-row" data-tone="warning">
              <span>Stok rendah</span>
              <span className="ks-tabular">{loading ? "..." : summary.lowStockItemCount}</span>
            </Link>
            <Link href="/anomalies" className="ks-status-pill-row" data-tone="danger">
              <span>Stok negatif</span>
              <span className="ks-tabular">{loading ? "..." : summary.negativeItemCount}</span>
            </Link>
          </div>
          {summary.negativeDeficitValue !== null && summary.negativeItemCount > 0 ? (
            <p className="ks-helper ks-tabular" style={{ margin: "12px 0 0" }}>
              Total nilai defisit terpisah:{" "}
              <strong style={{ color: "var(--ks-danger-text)" }}>
                {formatIdrFromDecimalString(summary.negativeDeficitValue)}
              </strong>
            </p>
          ) : null}
        </div>
      </section>

      {/* 3. Aktivitas Terbaru */}
      <section className="ks-card" aria-label="Aktivitas terbaru">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
          <h2 className="ks-card-title" style={{ margin: 0 }}>
            Aktivitas terbaru
          </h2>
          <Link
            href="/inventory"
            style={{ fontSize: "13px", fontWeight: 600, color: "var(--ks-primary-strong)" }}
          >
            Lihat semua ledger →
          </Link>
        </div>

        {loading ? (
          <p className="ks-helper">Memuat aktivitas mutasi terbaru...</p>
        ) : movements.length === 0 ? (
          <EmptyState
            title="Belum ada aktivitas mutasi stok"
            description="Mulai dari Saldo Awal atau klik tombol + Pembelian di pojok kanan atas."
          />
        ) : (
          <div className="ks-activity-list">
            {movements.map((mv) => (
              <div key={mv.id} className="ks-activity-row">
                <span style={{ fontWeight: 600, color: "var(--ks-text)" }}>
                  {mv.name ?? mv.sku ?? `Item #${mv.itemId}`}
                </span>
                <span style={{ color: "var(--ks-muted)" }}>
                  {MOVEMENT_FRIENDLY_LABELS[mv.movementType] ?? mv.movementType}
                </span>
                <span className="ks-tabular" style={{ fontWeight: 700, textAlign: "right" }}>
                  {formatSignedActivityQty(mv.qtyDelta, mv.baseUnit ?? "")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </WorkspaceShell>
  );
}
