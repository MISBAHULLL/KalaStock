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

interface SalesOrderRow {
  readonly id: string;
  readonly externalReceiptNo: string;
  readonly sourceSystem: string;
  readonly soldAt: string;
  readonly costingStatus: string;
  readonly netRevenue: string;
  readonly originalCogs?: string | null;
}

export default function SalesPage() {
  const [orders, setOrders] = useState<readonly SalesOrderRow[]>([]);
  const [receiptNo, setReceiptNo] = useState("");
  const [itemId, setItemId] = useState("");
  const [isNonStock, setIsNonStock] = useState(false);
  const [qtySold, setQtySold] = useState("1");
  const [unitPrice, setUnitPrice] = useState("25000.00");
  const [discount, setDiscount] = useState("0.00");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"receiptNo" | "itemId" | "qtySold" | "unitPrice" | "discount", string | undefined>>
  >({});
  const [confirmSaleOpen, setConfirmSaleOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: SalesOrderRow[] }>("/sales-orders");
      setOrders(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat data penjualan.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function handlePostSale(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setWarning(null);
    setMessage(null);
    const errors: Partial<Record<"receiptNo" | "itemId" | "qtySold" | "unitPrice" | "discount", string | undefined>> = {};
    if (!receiptNo.trim()) errors.receiptNo = "Nomor struk wajib diisi.";
    if (!isNonStock && !itemId.trim()) errors.itemId = "ID item / menu wajib diisi (kecuali biaya non-stok).";
    if (!qtySold.trim() || Number(qtySold) <= 0 || Number.isNaN(Number(qtySold))) {
      errors.qtySold = "Qty terjual harus lebih dari 0.";
    }
    if (!unitPrice.trim() || Number(unitPrice) < 0 || Number.isNaN(Number(unitPrice))) {
      errors.unitPrice = "Harga satuan wajib diisi dengan angka valid.";
    }
    if (!discount.trim() || Number(discount) < 0 || Number.isNaN(Number(discount))) {
      errors.discount = "Diskon harus berupa angka valid (>= 0).";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setConfirmSaleOpen(true);
  }

  async function executePostSale() {
    setError(null);
    setWarning(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ order: SalesOrderRow }>("/sales-orders", {
        method: "POST",
        idempotencyKey: createIdempotencyKey("sale"),
        body: {
          externalReceiptNo: receiptNo.trim(),
          sourceSystem: "MANUAL",
          soldAt: new Date().toISOString(),
          items: [
            {
              itemId: isNonStock ? null : itemId.trim(),
              isNonStock,
              qtySold: qtySold.trim(),
              unitPrice: unitPrice.trim(),
              discount: discount.trim(),
            },
          ],
        },
      });
      setReceiptNo("");
      setFieldErrors({});
      setConfirmSaleOpen(false);
      if (res.order.costingStatus === "PROVISIONAL" || res.order.costingStatus === "UNCOSTED") {
        setWarning(
          `Struk ${res.order.externalReceiptNo} berhasil diposting dengan peringatan stok negatif (${res.order.costingStatus}). Tindak lanjuti di Pusat Anomali.`,
        );
      } else {
        setMessage(`Struk ${res.order.externalReceiptNo} berhasil diposting dengan HPP final.`);
      }
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memposting penjualan.");
      setConfirmSaleOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Penjualan Manual & Refund"
      subtitle="Penjualan sah tetap dapat diposting walau stok menembus nol (menghasilkan peringatan anomali)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {warning ? <AlertBanner tone="warning" title="Penjualan Berhasil dengan Peringatan Stok Negatif">{warning}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard title="Catat Struk Penjualan Manual">
        <form onSubmit={handlePostSale} noValidate className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="sale-rec" className="ks-label">No. Struk</label>
            <input
              id="sale-rec"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.receiptNo)}
              placeholder="MAN-2026-001"
              value={receiptNo}
              onChange={(e) => {
                setReceiptNo(e.target.value);
                if (fieldErrors.receiptNo) setFieldErrors((p) => ({ ...p, receiptNo: undefined }));
              }}
            />
            <FieldError message={fieldErrors.receiptNo} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-item" className="ks-label">ID Item / Menu</label>
            <input
              id="sale-item"
              disabled={isNonStock}
              aria-invalid={Boolean(fieldErrors.itemId)}
              className="ks-input ks-tabular"
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                if (fieldErrors.itemId) setFieldErrors((p) => ({ ...p, itemId: undefined }));
              }}
            />
            <FieldError message={fieldErrors.itemId} />
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", marginTop: "4px" }}>
              <input
                type="checkbox"
                checked={isNonStock}
                onChange={(e) => {
                  setIsNonStock(e.target.checked);
                  if (e.target.checked) setFieldErrors((p) => ({ ...p, itemId: undefined }));
                }}
              />
              Biaya non-stok (ongkir / service charge — tanpa pemotongan stok)
            </label>
          </div>
          <div className="ks-field">
            <label htmlFor="sale-qty" className="ks-label">Qty Terjual</label>
            <input
              id="sale-qty"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.qtySold)}
              value={qtySold}
              onChange={(e) => {
                setQtySold(e.target.value);
                if (fieldErrors.qtySold) setFieldErrors((p) => ({ ...p, qtySold: undefined }));
              }}
            />
            <FieldError message={fieldErrors.qtySold} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-price" className="ks-label">Harga Satuan (IDR)</label>
            <input
              id="sale-price"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.unitPrice)}
              value={unitPrice}
              onChange={(e) => {
                setUnitPrice(e.target.value);
                if (fieldErrors.unitPrice) setFieldErrors((p) => ({ ...p, unitPrice: undefined }));
              }}
            />
            <FieldError message={fieldErrors.unitPrice} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-disc" className="ks-label">Diskon Total Baris (IDR)</label>
            <input
              id="sale-disc"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.discount)}
              value={discount}
              onChange={(e) => {
                setDiscount(e.target.value);
                if (fieldErrors.discount) setFieldErrors((p) => ({ ...p, discount: undefined }));
              }}
            />
            <FieldError message={fieldErrors.discount} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              {busy ? "Memposting..." : "Post Penjualan"}
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={`Riwayat Penjualan (${orders.length})`}>
        {orders.length === 0 ? (
          <EmptyState title="Belum ada transaksi penjualan" description="Catat penjualan manual di atas atau impor struk POS lewat halaman Impor CSV POS." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>No. Struk</th>
                  <th>Sumber</th>
                  <th>Pendapatan Bersih</th>
                  <th>HPP Asli (Snapshot)</th>
                  <th>Status Biaya</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="ks-tabular"><strong>{o.externalReceiptNo}</strong></td>
                    <td>{o.sourceSystem}</td>
                    <td className="ks-tabular">{formatIdrFromDecimalString(o.netRevenue)}</td>
                    <td className="ks-tabular">
                      {o.originalCogs !== undefined ? formatIdrFromDecimalString(o.originalCogs) : "—"}
                    </td>
                    <td><StatusBadge status={o.costingStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      <ConfirmDialog
        open={confirmSaleOpen}
        tone="primary"
        title="Posting penjualan manual?"
        description="Struk akan dicatat dan memotong stok bahan baku."
        detail={`${receiptNo || "—"} · Qty ${qtySold}`}
        confirmLabel="Post Penjualan"
        busy={busy}
        onCancel={() => setConfirmSaleOpen(false)}
        onConfirm={executePostSale}
      />
    </WorkspaceShell>
  );
}
