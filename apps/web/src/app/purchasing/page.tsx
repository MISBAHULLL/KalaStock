"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString, formatQuantityWithUnit } from "@kalastock/ui";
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

interface PurchaseRow {
  readonly id: string;
  readonly supplierName: string | null;
  readonly invoiceNo: string | null;
  readonly receivedAt: string;
  readonly status: string;
  readonly items: readonly {
    readonly id: string;
    readonly itemId: string;
    readonly baseQtyAdded: string;
    readonly totalCost?: string;
  }[];
}

export default function PurchasingPage() {
  const [purchases, setPurchases] = useState<readonly PurchaseRow[]>([]);
  const [supplierName, setSupplierName] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"supplierName" | "itemId" | "quantity" | "totalCost", string | undefined>>>({});
  const [pendingPost, setPendingPost] = useState<PurchaseRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: PurchaseRow[] }>("/purchases");
      setPurchases(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat daftar pembelian.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleCreateDraft(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const errors: Partial<Record<"supplierName" | "itemId" | "quantity" | "totalCost", string | undefined>> = {};
    if (!supplierName.trim()) errors.supplierName = "Nama supplier wajib diisi.";
    if (!itemId.trim()) errors.itemId = "ID item wajib diisi.";
    if (!quantity.trim() || Number(quantity) <= 0 || Number.isNaN(Number(quantity))) {
      errors.quantity = "Kuantitas dasar harus berupa angka lebih dari 0.";
    }
    if (!totalCost.trim() || Number(totalCost) < 0 || Number.isNaN(Number(totalCost))) {
      errors.totalCost = "Total biaya wajib diisi dengan angka valid (>= 0).";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await apiFetch("/purchases", {
        method: "POST",
        body: {
          supplierName: supplierName.trim(),
          invoiceNo: invoiceNo.trim() || null,
          receivedAt: new Date().toISOString(),
          lines: [{ itemId: itemId.trim(), quantity: quantity.trim(), totalCost: totalCost.trim() }],
        },
      });
      setSupplierName("");
      setInvoiceNo("");
      setQuantity("");
      setTotalCost("");
      setFieldErrors({});
      setMessage("Draf pembelian berhasil disimpan. Klik 'Post Penerimaan' untuk memperbarui stok & WMA.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal membuat draf pembelian.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePost(purchaseId: string) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch(`/purchases/${purchaseId}/post`, {
        method: "POST",
        idempotencyKey: createIdempotencyKey(`pur-${purchaseId}`),
      });
      setMessage(`Pembelian #${purchaseId} berhasil diposting ke ledger dan memperbarui WMA (serta melunasi defisit jika ada).`);
      setPendingPost(null);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memposting pembelian.");
      setPendingPost(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Pembelian & Penerimaan Barang"
      subtitle="Buat draf pembelian, kunci conversion snapshot, dan posting penerimaan atomik ke WMA"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard title="Buat Draf Pembelian Baru">
        <form onSubmit={handleCreateDraft} noValidate className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="supplier" className="ks-label">Nama Supplier</label>
            <input
              id="supplier"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.supplierName)}
              placeholder="PT Dairy Nusantara"
              value={supplierName}
              onChange={(e) => {
                setSupplierName(e.target.value);
                if (fieldErrors.supplierName) setFieldErrors((p) => ({ ...p, supplierName: undefined }));
              }}
            />
            <FieldError message={fieldErrors.supplierName} />
          </div>
          <div className="ks-field">
            <label htmlFor="invoice" className="ks-label">No. Invoice (Opsional)</label>
            <input id="invoice" className="ks-input" placeholder="INV-2026-001" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="pur-item" className="ks-label">ID Item (STOCKED)</label>
            <input
              id="pur-item"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.itemId)}
              placeholder="1"
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                if (fieldErrors.itemId) setFieldErrors((p) => ({ ...p, itemId: undefined }));
              }}
            />
            <FieldError message={fieldErrors.itemId} />
          </div>
          <div className="ks-field">
            <label htmlFor="pur-qty" className="ks-label">Kuantitas Dasar</label>
            <input
              id="pur-qty"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.quantity)}
              placeholder="1000"
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                if (fieldErrors.quantity) setFieldErrors((p) => ({ ...p, quantity: undefined }));
              }}
            />
            <FieldError message={fieldErrors.quantity} />
          </div>
          <div className="ks-field">
            <label htmlFor="pur-cost" className="ks-label">Total Biaya (IDR)</label>
            <input
              id="pur-cost"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.totalCost)}
              placeholder="25000.00"
              value={totalCost}
              onChange={(e) => {
                setTotalCost(e.target.value);
                if (fieldErrors.totalCost) setFieldErrors((p) => ({ ...p, totalCost: undefined }));
              }}
            />
            <FieldError message={fieldErrors.totalCost} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              {busy ? "Menyimpan..." : "+ Simpan Draf Pembelian"}
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={`Riwayat Pembelian (${purchases.length})`}>
        {purchases.length === 0 ? (
          <EmptyState title="Belum ada transaksi pembelian" description="Buat draf pembelian di atas untuk mulai mengisi stok bahan baku." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Supplier</th>
                  <th>Invoice</th>
                  <th>Detail Baris</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="ks-tabular">#{p.id}</td>
                    <td><strong>{p.supplierName ?? "—"}</strong></td>
                    <td className="ks-tabular">{p.invoiceNo ?? "—"}</td>
                    <td className="ks-tabular">
                      {p.items.map((l) => `Item #${l.itemId}: ${formatQuantityWithUnit(l.baseQtyAdded, "")}${l.totalCost ? ` (${formatIdrFromDecimalString(l.totalCost)})` : ""}`).join(", ")}
                    </td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                      {p.status === "DRAFT" ? (
                        <button
                          type="button"
                          className="ks-btn ks-btn-primary"
                          style={{ padding: "5px 12px", fontSize: "13px" }}
                          disabled={busy}
                          onClick={() => setPendingPost(p)}
                        >
                          Post Penerimaan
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
        open={Boolean(pendingPost)}
        tone="warning"
        title="Posting penerimaan pembelian?"
        description="Stok dan harga rata-rata (WMA) akan diperbarui permanen."
        detail={pendingPost ? `#${pendingPost.id} · ${pendingPost.supplierName ?? "—"}` : undefined}
        confirmLabel="Post Penerimaan"
        busy={busy}
        onCancel={() => setPendingPost(null)}
        onConfirm={() => {
          if (pendingPost) return handlePost(pendingPost.id);
        }}
      />
    </WorkspaceShell>
  );
}
