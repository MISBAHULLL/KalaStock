"use client";

import { useState, type FormEvent } from "react";
import { AlertBanner, SectionCard, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface ImportBatchView {
  readonly id: string;
  readonly status: string;
  readonly result: {
    readonly totalRows: number;
    readonly totalReceipts: number;
    readonly postedReceipts: number;
    readonly duplicateReceipts: number;
    readonly conflictReceipts: number;
    readonly unmappedReceipts: number;
    readonly invalidReceipts: number;
  };
}

export default function ImportsPage() {
  const [csvContent, setCsvContent] = useState(
    "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount\n",
  );
  const [batch, setBatch] = useState<ImportBatchView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleStage(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const staged = await apiFetch<ImportBatchView>("/imports/batches", {
        method: "POST",
        body: { sourceSystem: "POS_CSV", csvContent },
      });
      setBatch(staged);
      setMessage(`Batch #${staged.id} berhasil di-stage (${staged.result.totalRows} baris, ${staged.result.totalReceipts} struk). Klik 'Proses Batch' untuk memposting.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal men-stage CSV.");
    } finally {
      setBusy(false);
    }
  }

  async function handleProcess() {
    if (!batch) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const processed = await apiFetch<ImportBatchView>(`/imports/batches/${batch.id}/process`, {
        method: "POST",
      });
      setBatch(processed);
      setMessage(
        `Selesai diproses: ${processed.result.postedReceipts} diposting, ${processed.result.duplicateReceipts} duplikat dilewati, ${processed.result.unmappedReceipts} ditahan (unmapped), ${processed.result.conflictReceipts} konflik.`,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memproses batch CSV.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Impor CSV POS"
      subtitle="Staging, deduplikasi struk, penanganan menu unmapped, dan pemrosesan aman di-resume"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard
        title="Stage & Proses File CSV Standar"
        description="Kolom wajib: external_receipt_no, sold_at, item_sku, variant, quantity, unit_price, discount (maks. 10 MB / 10.000 baris)"
      >
        <form onSubmit={handleStage} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="ks-field">
            <label htmlFor="csv-area" className="ks-label">Konten CSV POS</label>
            <textarea
              id="csv-area"
              rows={7}
              className="ks-textarea ks-tabular"
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              1. Stage &amp; Validasi CSV
            </button>
            {batch ? (
              <button
                type="button"
                className="ks-btn ks-btn-lavender"
                disabled={busy}
                onClick={() => void handleProcess()}
              >
                2. Proses / Resume Batch #{batch.id}
              </button>
            ) : null}
          </div>
        </form>

        {batch ? (
          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <StatusBadge status={batch.status} />
            <span className="ks-helper ks-tabular">
              Posted: {batch.result.postedReceipts} · Duplikat: {batch.result.duplicateReceipts} ·
              Unmapped: {batch.result.unmappedReceipts} · Konflik: {batch.result.conflictReceipts} ·
              Invalid: {batch.result.invalidReceipts}
            </span>
          </div>
        ) : null}
      </SectionCard>
    </WorkspaceShell>
  );
}
