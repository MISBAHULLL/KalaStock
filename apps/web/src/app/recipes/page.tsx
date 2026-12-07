"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString } from "@kalastock/ui";
import { AlertBanner, EmptyState, SectionCard, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface RecipeRow {
  readonly id: string;
  readonly outputItemId: string;
  readonly version: number;
  readonly yieldQty: string;
  readonly status: string;
  readonly effectiveFrom: string | null;
  readonly ingredients: readonly {
    readonly id: string;
    readonly componentItemId: string;
    readonly netQty: string;
    readonly wastePct: string;
  }[];
}

interface RecipeCostEstimate {
  readonly recipeId: string;
  readonly outputItemName: string;
  readonly costCompleteness: string;
  readonly unitCostDisplay: string | null;
  readonly margin: {
    readonly marginStatus: string;
    readonly sellingPrice: string | null;
    readonly ingredientMargin: string | null;
    readonly foodCostPct: string | null;
  };
}

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<readonly RecipeRow[]>([]);
  const [costPreview, setCostPreview] = useState<RecipeCostEstimate | null>(null);
  const [outputItemId, setOutputItemId] = useState("");
  const [yieldQty, setYieldQty] = useState("1");
  const [componentItemId, setComponentItemId] = useState("");
  const [netQty, setNetQty] = useState("");
  const [wastePct, setWastePct] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: RecipeRow[] }>("/recipes");
      setRecipes(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat daftar resep.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleCreateDraft(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch("/recipes", {
        method: "POST",
        body: {
          outputItemId,
          yieldQty,
          ingredients: [{ componentItemId, netQty, wastePct }],
        },
      });
      setMessage("Draf resep berhasil dibuat. Kamu bisa preview HPP read-only sebelum publish.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal membuat resep.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish(recipeId: string) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch(`/recipes/${recipeId}/publish`, {
        method: "POST",
        body: { effectiveFrom: new Date().toISOString() },
      });
      setMessage(`Resep #${recipeId} berhasil dipublikasikan dan kini aktif (immutable).`);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memublikasikan resep.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewCost(recipeId: string) {
    setError(null);
    setBusy(true);
    try {
      const est = await apiFetch<RecipeCostEstimate>(`/recipes/${recipeId}/cost`);
      setCostPreview(est);
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memuat estimasi HPP.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Resep & Estimasi HPP Bahan"
      subtitle="Bangun resep bertingkat hingga 5 level, publikasikan versi, dan tinjau HPP read-only tanpa mutasi stok"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      {costPreview ? (
        <AlertBanner tone="info" title={`Preview HPP Read-Only — ${costPreview.outputItemName} (Resep #${costPreview.recipeId})`}>
          HPP per unit: <strong className="ks-tabular">{formatIdrFromDecimalString(costPreview.unitCostDisplay)}</strong> ·{" "}
          Margin bahan &amp; kemasan:{" "}
          <strong className="ks-tabular">{formatIdrFromDecimalString(costPreview.margin.ingredientMargin)}</strong>{" "}
          {costPreview.margin.foodCostPct ? `(Food Cost ${costPreview.margin.foodCostPct}%)` : ""} ·{" "}
          <StatusBadge status={costPreview.costCompleteness} /> <StatusBadge status={costPreview.margin.marginStatus} />
        </AlertBanner>
      ) : null}

      <SectionCard title="Buat Draf Resep Baru">
        <form onSubmit={handleCreateDraft} className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="rec-out" className="ks-label">ID Output Item (SEMI_FINISHED / FINISHED_GOOD)</label>
            <input id="rec-out" required className="ks-input ks-tabular" value={outputItemId} onChange={(e) => setOutputItemId(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="rec-yield" className="ks-label">Yield Resep</label>
            <input id="rec-yield" required className="ks-input ks-tabular" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="rec-comp" className="ks-label">ID Komponen Bahan</label>
            <input id="rec-comp" required className="ks-input ks-tabular" value={componentItemId} onChange={(e) => setComponentItemId(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="rec-net" className="ks-label">Takaran Bersih (Net Qty)</label>
            <input id="rec-net" required className="ks-input ks-tabular" value={netQty} onChange={(e) => setNetQty(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="rec-waste" className="ks-label">Standard Waste % (0..&lt;100)</label>
            <input id="rec-waste" required className="ks-input ks-tabular" value={wastePct} onChange={(e) => setWastePct(e.target.value)} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              + Simpan Draf Resep
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={`Daftar Resep (${recipes.length})`}>
        {recipes.length === 0 ? (
          <EmptyState title="Belum ada resep" description="Buat draf resep untuk menghitung HPP bahan dan mengaktifkan pemotongan stok otomatis." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Output Item</th>
                  <th>Versi</th>
                  <th>Yield</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {recipes.map((r) => (
                  <tr key={r.id}>
                    <td className="ks-tabular">#{r.id}</td>
                    <td className="ks-tabular">Item #{r.outputItemId}</td>
                    <td className="ks-tabular">v{r.version}</td>
                    <td className="ks-tabular">{r.yieldQty}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="ks-btn ks-btn-lavender"
                        style={{ padding: "5px 10px", fontSize: "13px" }}
                        disabled={busy}
                        onClick={() => void handlePreviewCost(r.id)}
                      >
                        Preview HPP
                      </button>
                      {r.status === "DRAFT" ? (
                        <button
                          type="button"
                          className="ks-btn ks-btn-primary"
                          style={{ padding: "5px 10px", fontSize: "13px" }}
                          disabled={busy}
                          onClick={() => void handlePublish(r.id)}
                        >
                          Publish
                        </button>
                      ) : null}
                    </td>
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
