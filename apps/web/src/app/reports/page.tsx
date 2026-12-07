"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString } from "@kalastock/ui";
import { AlertBanner, EmptyState, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface ProfitabilitySummary {
  readonly mode: "ORIGINAL" | "ADJUSTED";
  readonly orderCount: number;
  readonly finalOrderCount: number;
  readonly provisionalOrderCount: number;
  readonly uncostedOrderCount: number;
  readonly costCompleteness: "COMPLETE" | "PROVISIONAL" | "INCOMPLETE";
  readonly grossNetSales: string;
  readonly totalRefunds: string;
  readonly effectiveNetRevenue: string;
  readonly originalCogs: string | null;
  readonly knownOriginalCogs: string;
  readonly costAdjustmentsTotal: string;
  readonly adjustedCogs: string | null;
  readonly selectedCogs: string | null;
  readonly marginStatus: "FINAL" | "PROVISIONAL" | "UNCOSTED" | "NOT_APPLICABLE";
  readonly ingredientMargin: string | null;
  readonly ingredientMarginPct: string | null;
  readonly foodCostPct: string | null;
}

interface ProfitabilityResponse {
  readonly summary: ProfitabilitySummary;
  readonly orders: readonly {
    readonly id: string;
    readonly externalReceiptNo: string | null;
    readonly soldAt: string;
    readonly netRevenue: string;
    readonly originalCogs: string | null;
    readonly costingStatus: string;
  }[];
}

interface RecipeSummary {
  readonly id: string;
  readonly version: number;
  readonly outputItemName?: string;
  readonly outputItemId: string;
  readonly status: string;
}

interface SimulationResult {
  readonly outputItemName: string;
  readonly baseline: {
    readonly unitCostDisplay: string | null;
    readonly margin: { readonly ingredientMargin: string | null; readonly foodCostPct: string | null };
  };
  readonly simulated: {
    readonly unitCostDisplay: string | null;
    readonly margin: { readonly ingredientMargin: string | null; readonly foodCostPct: string | null };
  };
  readonly unitCostDisplayDelta: string | null;
  readonly ingredientMarginDelta: string | null;
}

export default function ReportsPage() {
  const [mode, setMode] = useState<"ADJUSTED" | "ORIGINAL">("ADJUSTED");
  const [report, setReport] = useState<ProfitabilityResponse | null>(null);
  const [recipes, setRecipes] = useState<readonly RecipeSummary[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [sellingPriceOverride, setSellingPriceOverride] = useState("");
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [profRes, recRes] = await Promise.all([
          apiFetch<ProfitabilityResponse>(`/reports/profitability?mode=${mode}`),
          apiFetch<{ items: RecipeSummary[] }>("/recipes"),
        ]);
        if (!active) return;
        setReport(profRes);
        setRecipes(recRes.items);
        if (!selectedRecipeId && recRes.items.length > 0) {
          setSelectedRecipeId(recRes.items[0]!.id);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? `${err.message} (${err.code})`
            : "Gagal memuat laporan profitabilitas.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [mode, selectedRecipeId]);

  async function handleSimulate(e: FormEvent) {
    e.preventDefault();
    if (!selectedRecipeId) return;
    setError(null);
    try {
      const res = await apiFetch<SimulationResult>("/cost-simulator", {
        method: "POST",
        body: JSON.stringify({
          recipeId: selectedRecipeId,
          ...(sellingPriceOverride.trim() ? { sellingPriceOverride: sellingPriceOverride.trim() } : {}),
          ingredientCostOverrides: [],
        }),
      });
      setSimResult(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : "Gagal menjalankan simulasi HPP.",
      );
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Reports & Cost Simulator"
      subtitle="Original vs Adjusted COGS, indikator kelengkapan biaya, simulasi HPP read-only, dan ekspor CSV aman"
      headerAction={
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <a href="/api/v1/reports/export?type=PROFITABILITY" className="ks-btn ks-btn-secondary">
            Export Profitabilitas CSV
          </a>
          <a href="/api/v1/reports/export?type=INVENTORY" className="ks-btn ks-btn-primary">
            Export Stok CSV
          </a>
        </div>
      }
    >
      {error ? (
        <AlertBanner tone="warning" title="Akses laporan terbatas atau sesi belum aktif">
          {error}
        </AlertBanner>
      ) : null}

      <section className="ks-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
          <h2 className="ks-card-title" style={{ margin: 0 }}>
            Ringkasan Profitabilitas ({mode})
          </h2>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className={`ks-btn ${mode === "ADJUSTED" ? "ks-btn-primary" : "ks-btn-secondary"}`}
              onClick={() => setMode("ADJUSTED")}
            >
              Adjusted COGS
            </button>
            <button
              type="button"
              className={`ks-btn ${mode === "ORIGINAL" ? "ks-btn-primary" : "ks-btn-secondary"}`}
              onClick={() => setMode("ORIGINAL")}
            >
              Original Snapshot
            </button>
          </div>
        </div>

        {loading ? (
          <p className="ks-helper">Memuat data laporan...</p>
        ) : !report ? (
          <EmptyState title="Belum ada data laporan" description="Masuk dengan akun Owner untuk mengakses laporan profitabilitas." />
        ) : (
          <div className="ks-grid-kpi">
            <div className="ks-kpi-tile" data-variant="peach">
              <span className="ks-kpi-label">Net Revenue Efektif</span>
              <span className="ks-kpi-value ks-tabular">
                {formatIdrFromDecimalString(report.summary.effectiveNetRevenue)}
              </span>
              <span className="ks-kpi-meta ks-tabular">
                Refund: {formatIdrFromDecimalString(report.summary.totalRefunds)}
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lavender">
              <span className="ks-kpi-label">HPP ({report.summary.mode})</span>
              <span className="ks-kpi-value ks-tabular">
                {report.summary.selectedCogs !== null
                  ? formatIdrFromDecimalString(report.summary.selectedCogs)
                  : "Biaya belum lengkap"}
              </span>
              <span className="ks-kpi-meta ks-tabular">
                Penyesuaian: {formatIdrFromDecimalString(report.summary.costAdjustmentsTotal)}
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lime">
              <span className="ks-kpi-label">Margin Bahan</span>
              <span className="ks-kpi-value ks-tabular">
                {report.summary.ingredientMargin !== null
                  ? formatIdrFromDecimalString(report.summary.ingredientMargin)
                  : report.summary.marginStatus}
              </span>
              <span className="ks-kpi-meta ks-tabular">
                Food cost: {report.summary.foodCostPct ? `${report.summary.foodCostPct}%` : "—"}
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="sky">
              <span className="ks-kpi-label">Kelengkapan Biaya</span>
              <span className="ks-kpi-value">
                <StatusBadge status={report.summary.costCompleteness} />
              </span>
              <span className="ks-kpi-meta ks-tabular">
                {report.summary.finalOrderCount} final · {report.summary.provisionalOrderCount} prov · {report.summary.uncostedOrderCount} uncosted
              </span>
            </div>
          </div>
        )}
      </section>

      <section className="ks-card">
        <h2 className="ks-card-title">Cost Simulator (Read-Only — Tanpa Mutasi Stok)</h2>
        <form onSubmit={handleSimulate} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="ks-field" style={{ minWidth: "240px", flex: 1 }}>
            <label htmlFor="sim-recipe">Resep</label>
            <select
              id="sim-recipe"
              className="ks-input"
              value={selectedRecipeId}
              onChange={(e) => setSelectedRecipeId(e.target.value)}
            >
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  Resep #{r.id} (v{r.version} · {r.status})
                </option>
              ))}
            </select>
          </div>
          <div className="ks-field" style={{ minWidth: "200px" }}>
            <label htmlFor="sim-price">Simulasi Harga Jual (Rp)</label>
            <input
              id="sim-price"
              className="ks-input"
              placeholder="Contoh: 28000.00"
              value={sellingPriceOverride}
              onChange={(e) => setSellingPriceOverride(e.target.value)}
            />
          </div>
          <button type="submit" className="ks-btn ks-btn-primary">
            Jalankan Simulasi
          </button>
        </form>

        {simResult ? (
          <div style={{ marginTop: "16px", display: "grid", gap: "8px", fontSize: "14px" }}>
            <p style={{ margin: 0 }}>
              <strong>{simResult.outputItemName}</strong> — HPP Baseline:{" "}
              <strong className="ks-tabular">
                {formatIdrFromDecimalString(simResult.baseline.unitCostDisplay)}
              </strong>{" "}
              → Simulasi:{" "}
              <strong className="ks-tabular">
                {formatIdrFromDecimalString(simResult.simulated.unitCostDisplay)}
              </strong>{" "}
              (Delta: {simResult.unitCostDisplayDelta ?? "—"})
            </p>
            <p style={{ margin: 0, color: "var(--ks-muted)" }}>
              Margin Bahan: {formatIdrFromDecimalString(simResult.baseline.margin.ingredientMargin)} →{" "}
              {formatIdrFromDecimalString(simResult.simulated.margin.ingredientMargin)} (Delta:{" "}
              {simResult.ingredientMarginDelta ?? "—"})
            </p>
          </div>
        ) : null}
      </section>
    </WorkspaceShell>
  );
}
