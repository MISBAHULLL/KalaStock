"use client";

import { useState, type FormEvent } from "react";
import {
  AlertBanner,
  ConfirmDialog,
  FieldError,
  SectionCard,
  StatusBadge,
} from "../../components/ui-primitives";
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
  const [csvError, setCsvError] = useState<string | undefined>(undefined);
  const [confirmProcessOpen, setConfirmProcessOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleStage(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const lines = csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setCsvError("Masukkan header dan minimal 1 baris data transaksi CSV sebelum men-stage.");
      document.getElementById("csv-area")?.focus();
      return;
    }
    setCsvError(undefined);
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
      setConfirmProcessOpen(false);
      setMessage(
        `Selesai diproses: ${processed.result.postedReceipts} diposting, ${processed.result.duplicateReceipts} duplikat dilewati, ${processed.result.unmappedReceipts} ditahan (unmapped), ${processed.result.conflictReceipts} konflik.`,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memproses batch CSV.");
      setConfirmProcessOpen(false);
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
        <form onSubmit={handleStage} noValidate style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="ks-field">
            <label htmlFor="csv-area" className="ks-label">Konten CSV POS</label>
            <textarea
              id="csv-area"
              rows={7}
              className="ks-textarea ks-tabular"
              aria-invalid={Boolean(csvError)}
              value={csvContent}
              onChange={(e) => {
                setCsvContent(e.target.value);
                if (csvError) setCsvError(undefined);
              }}
            />
            <FieldError message={csvError} />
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
                onClick={() => setConfirmProcessOpen(true)}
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
      <ConfirmDialog
        open={confirmProcessOpen}
        tone="warning"
        title="Proses batch CSV POS?"
        description="Seluruh struk valid akan diposting dan memotong stok bahan baku."
        detail={batch ? `Batch #${batch.id} · ${batch.result.totalReceipts} struk` : undefined}
        confirmLabel="Proses Batch"
        busy={busy}
        onCancel={() => setConfirmProcessOpen(false)}
        onConfirm={handleProcess}
      />
    </WorkspaceShell>
  );
}
