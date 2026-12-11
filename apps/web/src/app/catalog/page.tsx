"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatIdrFromDecimalString } from "@kalastock/ui";
import { AlertBanner, EmptyState, FieldError, SectionCard } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface CatalogItem {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly itemType: string;
  readonly fulfillmentMode: string;
  readonly baseUnit: string;
  readonly isActive: boolean;
  readonly sellingPrice: string | null;
}

export default function CatalogPage() {
  const [items, setItems] = useState<readonly CatalogItem[]>([]);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [itemType, setItemType] = useState("RAW_MATERIAL");
  const [fulfillmentMode, setFulfillmentMode] = useState("STOCKED");
  const [baseUnit, setBaseUnit] = useState("gram");
  const [sellingPrice, setSellingPrice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"sku" | "name" | "sellingPrice", string | undefined>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: CatalogItem[] }>("/items");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat katalog item.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const errors: Partial<Record<"sku" | "name" | "sellingPrice", string | undefined>> = {};
    if (!sku.trim()) errors.sku = "Kode SKU wajib diisi.";
    if (!name.trim()) errors.name = "Nama item wajib diisi.";
    if (sellingPrice.trim() && (Number.isNaN(Number(sellingPrice)) || Number(sellingPrice) < 0)) {
      errors.sellingPrice = "Harga jual harus berupa angka valid (>= 0).";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await apiFetch("/items", {
        method: "POST",
        body: {
          sku: sku.trim(),
          name: name.trim(),
          itemType,
          fulfillmentMode: itemType === "RAW_MATERIAL" ? "STOCKED" : fulfillmentMode,
          baseUnit,
          sellingPrice: sellingPrice.trim() ? sellingPrice.trim() : null,
        },
      });
      setSku("");
      setName("");
      setSellingPrice("");
      setFieldErrors({});
      setMessage("Item berhasil ditambahkan ke katalog.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal menambah item.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Katalog Bahan & Menu"
      subtitle="Kelola bahan baku (STOCKED), bahan setengah jadi, dan menu jual (MAKE_TO_ORDER / STOCKED)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard title="Tambah Item Baru" description="Bahan baku (RAW_MATERIAL) otomatis menggunakan mode STOCKED">
        <form onSubmit={handleCreate} noValidate className="ks-grid-2">
          <div className="ks-field">
            <label htmlFor="sku" className="ks-label">SKU</label>
            <input
              id="sku"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.sku)}
              placeholder="MILK-UHT-01"
              value={sku}
              onChange={(e) => {
                setSku(e.target.value);
                if (fieldErrors.sku) setFieldErrors((p) => ({ ...p, sku: undefined }));
              }}
            />
            <FieldError message={fieldErrors.sku} />
          </div>
          <div className="ks-field">
            <label htmlFor="item-name" className="ks-label">Nama Item</label>
            <input
              id="item-name"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.name)}
              placeholder="Fresh Milk Full Cream"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
            />
            <FieldError message={fieldErrors.name} />
          </div>
          <div className="ks-field">
            <label htmlFor="item-type" className="ks-label">Tipe Item</label>
            <select
              id="item-type"
              className="ks-select"
              value={itemType}
              onChange={(e) => {
                setItemType(e.target.value);
                if (e.target.value === "RAW_MATERIAL") setFulfillmentMode("STOCKED");
              }}
            >
              <option value="RAW_MATERIAL">Bahan Baku (RAW_MATERIAL)</option>
              <option value="SEMI_FINISHED">Setengah Jadi (SEMI_FINISHED)</option>
              <option value="FINISHED_GOOD">Menu Jual (FINISHED_GOOD)</option>
            </select>
          </div>
          <div className="ks-field">
            <label htmlFor="mode" className="ks-label">Mode Pemenuhan</label>
            <select
              id="mode"
              className="ks-select"
              value={itemType === "RAW_MATERIAL" ? "STOCKED" : fulfillmentMode}
              disabled={itemType === "RAW_MATERIAL"}
              onChange={(e) => setFulfillmentMode(e.target.value)}
            >
              <option value="STOCKED">Disimpan sebagai Stok (STOCKED)</option>
              <option value="MAKE_TO_ORDER">Dibuat Saat Pesanan (MAKE_TO_ORDER)</option>
            </select>
          </div>
          <div className="ks-field">
            <label htmlFor="unit" className="ks-label">Satuan Dasar</label>
            <select id="unit" className="ks-select" value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)}>
              <option value="gram">gram</option>
              <option value="ml">ml</option>
              <option value="pcs">pcs</option>
            </select>
          </div>
          <div className="ks-field">
            <label htmlFor="price" className="ks-label">Harga Jual (Opsional, IDR)</label>
            <input
              id="price"
              className="ks-input ks-tabular"
              aria-invalid={Boolean(fieldErrors.sellingPrice)}
              placeholder="25000.00"
              value={sellingPrice}
              onChange={(e) => {
                setSellingPrice(e.target.value);
                if (fieldErrors.sellingPrice) setFieldErrors((p) => ({ ...p, sellingPrice: undefined }));
              }}
            />
            <FieldError message={fieldErrors.sellingPrice} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              {busy ? "Menyimpan..." : "+ Simpan Item"}
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={`Daftar Item (${items.length})`}>
        {items.length === 0 ? (
          <EmptyState title="Katalog masih kosong" description="Mulai dengan menambahkan bahan baku seperti Biji Kopi, Susu, dan Gula." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>SKU</th>
                  <th>Nama</th>
                  <th>Tipe</th>
                  <th>Mode</th>
                  <th>Satuan</th>
                  <th>Harga Jual</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="ks-tabular">#{item.id}</td>
                    <td className="ks-tabular">{item.sku}</td>
                    <td><strong>{item.name}</strong></td>
                    <td>{item.itemType}</td>
                    <td>{item.fulfillmentMode}</td>
                    <td>{item.baseUnit}</td>
                    <td className="ks-tabular">{item.sellingPrice ? formatIdrFromDecimalString(item.sellingPrice) : "—"}</td>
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
