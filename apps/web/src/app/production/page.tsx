"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString } from "@kalastock/ui";
import {
  AlertBanner,
  ConfirmDialog,
  EmptyState,
  FieldError,
  SectionCard,
  StatusBadge,
} from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch, createIdempotencyKey } from "../../lib/api-client";

interface BatchRow {
  readonly id: string;
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly expectedYieldQty: string;
  readonly actualYieldQty: string | null;
  readonly totalCost?: string | null;
  readonly status: string;
  readonly producedAt: string;
}

export default function ProductionPage() {
  const [batches, setBatches] = useState<readonly BatchRow[]>([]);
  const [recipeId, setRecipeId] = useState("");
  const [expectedYieldQty, setExpectedYieldQty] = useState("1000");
  const [actualYieldInput, setActualYieldInput] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"recipeId" | "expectedYieldQty", string | undefined>>>({});
  const [pendingPostBatch, setPendingPostBatch] = useState<BatchRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: BatchRow[] }>("/production-batches");
      setBatches(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat batch produksi.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleCreateDraft(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const errors: Partial<Record<"recipeId" | "expectedYieldQty", string | undefined>> = {};
    if (!recipeId.trim()) errors.recipeId = "ID resep wajib diisi.";
    if (!expectedYieldQty.trim() || Number(expectedYieldQty) <= 0 || Number.isNaN(Number(expectedYieldQty))) {
      errors.expectedYieldQty = "Target yield harus berupa angka lebih dari 0.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await apiFetch("/production-batches", {
        method: "POST",
        body: { recipeId: recipeId.trim(), expectedYieldQty: expectedYieldQty.trim(), producedAt: new Date().toISOString() },
      });
      setFieldErrors({});
      setMessage("Draf produksi dibuat. Masukkan hasil aktual (0 diperbolehkan untuk batch gagal) lalu klik Post.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal membuat draf produksi.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePostBatch(batch: BatchRow) {
    setError(null);
    setMessage(null);
    setBusy(true);
    const actualYieldQty = actualYieldInput[batch.id] ?? batch.expectedYieldQty;
    try {
      await apiFetch(`/production-batches/${batch.id}/post`, {
        method: "POST",
        idempotencyKey: createIdempotencyKey(`prod-${batch.id}`),
        body: { actualYieldQty },
      });
      setMessage(`Batch produksi #${batch.id} berhasil diposting dengan yield aktual ${actualYieldQty}.`);
      setPendingPostBatch(null);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memposting produksi.");
      setPendingPostBatch(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Produksi Batch"
      subtitle="Catat produksi bahan setengah jadi (STOCKED), hitung unit cost aktual, dan tangani batch gagal (yield = 0)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard title="Buat Draf Batch Produksi">
        <form onSubmit={handleCreateDraft} noValidate className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="prod-rec" className="ks-label">ID Resep (PUBLISHED, Output STOCKED)</label>
            <input
              id="prod-rec"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.recipeId)}
              placeholder="Contoh: 1"
              value={recipeId}
              onChange={(e) => {
                setRecipeId(e.target.value);
                if (fieldErrors.recipeId) setFieldErrors((p) => ({ ...p, recipeId: undefined }));
              }}
            />
            <FieldError message={fieldErrors.recipeId} />
          </div>
          <div className="ks-field">
            <label htmlFor="prod-exp" className="ks-label">Target Yield</label>
            <input
              id="prod-exp"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.expectedYieldQty)}
              value={expectedYieldQty}
              onChange={(e) => {
                setExpectedYieldQty(e.target.value);
                if (fieldErrors.expectedYieldQty) setFieldErrors((p) => ({ ...p, expectedYieldQty: undefined }));
              }}
            />
            <FieldError message={fieldErrors.expectedYieldQty} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              + Buat Draf Produksi
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={`Riwayat Produksi (${batches.length})`}>
        {batches.length === 0 ? (
          <EmptyState title="Belum ada batch produksi" description="Buat draf produksi untuk mulai mengonversi bahan baku menjadi bahan setengah jadi." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Output Item</th>
                  <th>Target Yield</th>
                  <th>Yield Aktual</th>
                  <th>Total Biaya</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="ks-tabular">#{b.id}</td>
                    <td className="ks-tabular">Item #{b.outputItemId}</td>
                    <td className="ks-tabular">{b.expectedYieldQty}</td>
                    <td className="ks-tabular">
                      {b.status === "DRAFT" ? (
                        <input
                          aria-label={`Yield aktual batch ${b.id}`}
                          className="ks-input ks-tabular"
                          style={{ width: "120px" }}
                          value={actualYieldInput[b.id] ?? b.expectedYieldQty}
                          onChange={(e) =>
                            setActualYieldInput((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                        />
                      ) : (
                        b.actualYieldQty ?? "—"
                      )}
                    </td>
                    <td className="ks-tabular">
                      {b.totalCost !== undefined ? formatIdrFromDecimalString(b.totalCost) : "—"}
                    </td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>
                      {b.status === "DRAFT" ? (
                        <button
                          type="button"
                          className="ks-btn ks-btn-primary"
                          style={{ padding: "5px 12px", fontSize: "13px" }}
                          disabled={busy}
                          onClick={() => setPendingPostBatch(b)}
                        >
                          Post Batch
                        </button>
                      ) : (
                        <span className="ks-helper">Final</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      <ConfirmDialog
        open={Boolean(pendingPostBatch)}
        tone="warning"
        title="Posting batch produksi?"
        description="Bahan baku akan terpotong dan yield aktual dicatat permanen."
        detail={
          pendingPostBatch
            ? `Batch #${pendingPostBatch.id} · Yield: ${actualYieldInput[pendingPostBatch.id] ?? pendingPostBatch.expectedYieldQty}`
            : undefined
        }
        confirmLabel="Post Batch"
        busy={busy}
        onCancel={() => setPendingPostBatch(null)}
        onConfirm={() => {
          if (pendingPostBatch) return handlePostBatch(pendingPostBatch);
        }}
      />
    </WorkspaceShell>
  );
}
