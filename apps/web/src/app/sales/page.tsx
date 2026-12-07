"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString } from "@kalastock/ui";
import { AlertBanner, EmptyState, SectionCard, StatusBadge } from "../../components/ui-primitives";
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

  async function handlePostSale(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setWarning(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ order: SalesOrderRow }>("/sales-orders", {
        method: "POST",
        idempotencyKey: createIdempotencyKey("sale"),
        body: {
          externalReceiptNo: receiptNo,
          sourceSystem: "MANUAL",
          soldAt: new Date().toISOString(),
          items: [
            {
              itemId: isNonStock ? null : itemId,
              isNonStock,
              qtySold,
              unitPrice,
              discount,
            },
          ],
        },
      });
      setReceiptNo("");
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
        <form onSubmit={handlePostSale} className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="sale-rec" className="ks-label">No. Struk</label>
            <input id="sale-rec" required className="ks-input" placeholder="MAN-2026-001" value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-item" className="ks-label">ID Item / Menu</label>
            <input id="sale-item" required={!isNonStock} disabled={isNonStock} className="ks-input ks-tabular" value={itemId} onChange={(e) => setItemId(e.target.value)} />
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", marginTop: "4px" }}>
              <input type="checkbox" checked={isNonStock} onChange={(e) => setIsNonStock(e.target.checked)} />
              Biaya non-stok (ongkir / service charge — tanpa pemotongan stok)
            </label>
          </div>
          <div className="ks-field">
            <label htmlFor="sale-qty" className="ks-label">Qty Terjual</label>
            <input id="sale-qty" required className="ks-input ks-tabular" value={qtySold} onChange={(e) => setQtySold(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-price" className="ks-label">Harga Satuan (IDR)</label>
            <input id="sale-price" required className="ks-input ks-tabular" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
          </div>
          <div className="ks-field">
            <label htmlFor="sale-disc" className="ks-label">Diskon Total Baris (IDR)</label>
            <input id="sale-disc" required className="ks-input ks-tabular" value={discount} onChange={(e) => setDiscount(e.target.value)} />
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
    </WorkspaceShell>
  );
}
