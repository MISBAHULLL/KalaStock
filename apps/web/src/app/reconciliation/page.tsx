"use client";

import { useState, type FormEvent } from "react";
import { AlertBanner, SectionCard, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch, createIdempotencyKey } from "../../lib/api-client";

interface StockCountSession {
  readonly id: string;
  readonly status: string;
  readonly items: readonly {
    readonly itemId: string;
    readonly baselineQty: string;
    readonly baselineVersion: string;
    readonly physicalQty: string | null;
  }[];
}

export default function ReconciliationPage() {
  const [wasteItemId, setWasteItemId] = useState("");
  const [wasteQty, setWasteQty] = useState("");
  const [wasteReason, setWasteReason] = useState("SPILL");
  const [countItemIds, setCountItemIds] = useState("");
  const [session, setSession] = useState<StockCountSession | null>(null);
  const [physicalByItem, setPhysicalByItem] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handlePostWaste(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch("/waste-records", {
        method: "POST",
        idempotencyKey: createIdempotencyKey("waste"),
        body: {
          itemId: wasteItemId,
          qty: wasteQty,
          reason: wasteReason,
          effectiveAt: new Date().toISOString(),
        },
      });
      setWasteQty("");
      setMessage("Catatan waste / pemakaian internal berhasil diposting.");
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal mencatat waste.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartCount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const ids = countItemIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await apiFetch<StockCountSession>("/stock-counts", {
        method: "POST",
        body: { itemIds: ids },
      });
      setSession(created);
      setMessage(`Sesi opname #${created.id} dibuat dengan snapshot baseline & versi stok terkunci.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memulai opname.");
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveCount() {
    if (!session) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const itemsPayload = session.items.map((row) => ({
        itemId: row.itemId,
        physicalQty: (physicalByItem[row.itemId] ?? "").trim(),
      }));
      await apiFetch(`/stock-counts/${session.id}/counts`, {
        method: "PATCH",
        body: { items: itemsPayload },
      });
      const approved = await apiFetch<{ session: StockCountSession }>(
        `/stock-counts/${session.id}/approve`,
        {
          method: "POST",
          idempotencyKey: createIdempotencyKey(`opname-${session.id}`),
          body: {
            effectiveAt: new Date().toISOString(),
            reason: "Persetujuan stock opname melalui workspace",
          },
        },
      );
      setSession(approved.session);
      setMessage(`Sesi stock opname #${session.id} berhasil disetujui & diposting.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal menyetujui opname.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Waste & Stock Opname"
      subtitle="Catat waste/internal use sebelum opname; opname mengunci baseline version (409 jika stale)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <div className="ks-grid-2">
        <SectionCard title="Catat Waste / Internal Use">
          <form onSubmit={handlePostWaste} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div className="ks-field">
              <label htmlFor="w-item" className="ks-label">ID Item</label>
              <input id="w-item" required className="ks-input ks-tabular" value={wasteItemId} onChange={(e) => setWasteItemId(e.target.value)} />
            </div>
            <div className="ks-field">
              <label htmlFor="w-qty" className="ks-label">Kuantitas</label>
              <input id="w-qty" required className="ks-input ks-tabular" value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} />
            </div>
            <div className="ks-field">
              <label htmlFor="w-reason" className="ks-label">Alasan</label>
              <select id="w-reason" className="ks-select" value={wasteReason} onChange={(e) => setWasteReason(e.target.value)}>
                <option value="SPILL">Tumpah (WASTE_OUT)</option>
                <option value="SPOILED">Basi / Rusak (WASTE_OUT)</option>
                <option value="EXPIRED">Kedaluwarsa (WASTE_OUT)</option>
                <option value="PREPARATION_ERROR">Salah Racik (WASTE_OUT)</option>
                <option value="INTERNAL_USE">Pemakaian Internal (INTERNAL_USE_OUT)</option>
              </select>
            </div>
            <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
              Post Waste
            </button>
          </form>
        </SectionCard>

        <SectionCard
          title="Sesi Stock Opname"
          description="Isi 0 untuk rak kosong (sah); kolom kosong tidak diizinkan (T27)"
        >
          <form onSubmit={handleStartCount} style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
            <div className="ks-field" style={{ flex: 1 }}>
              <label htmlFor="c-items" className="ks-label">ID Item (pisah koma)</label>
              <input id="c-items" required className="ks-input ks-tabular" placeholder="1, 2" value={countItemIds} onChange={(e) => setCountItemIds(e.target.value)} />
            </div>
            <button type="submit" className="ks-btn ks-btn-lavender" disabled={busy}>
              Mulai Sesi
            </button>
          </form>

          {session ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <strong>Sesi #{session.id}</strong>
                <StatusBadge status={session.status} />
              </div>
              {session.items.map((item) => (
                <div key={item.itemId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                  <span className="ks-tabular" style={{ fontSize: "13px" }}>
                    Item #{item.itemId} (Baseline: {item.baselineQty} · v{item.baselineVersion})
                  </span>
                  <input
                    aria-label={`Hitungan fisik item ${item.itemId}`}
                    className="ks-input ks-tabular"
                    style={{ width: "120px" }}
                    placeholder="Isi angka (0 sah)"
                    disabled={session.status !== "DRAFT"}
                    value={physicalByItem[item.itemId] ?? item.physicalQty ?? ""}
                    onChange={(e) =>
                      setPhysicalByItem((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                    }
                  />
                </div>
              ))}
              {session.status === "DRAFT" ? (
                <button type="button" className="ks-btn ks-btn-primary" disabled={busy} onClick={() => void handleApproveCount()}>
                  Setujui &amp; Post Opname (Owner)
                </button>
              ) : null}
            </div>
          ) : null}
        </SectionCard>
      </div>
    </WorkspaceShell>
  );
}
