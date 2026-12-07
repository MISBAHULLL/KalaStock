"use client";

import { useEffect, useState } from "react";
import { AlertBanner, EmptyState, SectionCard, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface AnomalyView {
  readonly id: string;
  readonly itemSku: string;
  readonly itemName: string;
  readonly deficitStatus: string;
  readonly costStatus: string;
  readonly investigationStatus: string;
  readonly reason: string | null;
}

export default function AnomaliesPage() {
  const [anomalies, setAnomalies] = useState<readonly AnomalyView[]>([]);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await apiFetch<{ items: AnomalyView[] }>("/anomalies");
      setAnomalies(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Gagal memuat Pusat Anomali.");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleUpdate(id: string, nextStatus: "INVESTIGATING" | "RESOLVED") {
    const reason = (reasonById[id] ?? "").trim();
    if (reason.length < 3) {
      setError("Masukkan alasan investigasi minimal 3 karakter sebelum memperbarui status.");
      return;
    }
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch(`/anomalies/${id}/investigate`, {
        method: "PATCH",
        body: { investigationStatus: nextStatus, reason },
      });
      setMessage(`Anomali #${id} diperbarui menjadi ${nextStatus} dan dicatat di audit log.`);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memperbarui anomali.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Pusat Anomali Stok Negatif"
      subtitle="Memisahkan status pelunasan defisit, status biaya, dan status investigasi manusia (FR-NEG-012)"
    >
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

      <SectionCard title={`Daftar Anomali (${anomalies.length})`}>
        {anomalies.length === 0 ? (
          <EmptyState title="Tidak ada anomali stok negatif" description="Semua saldo persediaan berada dalam kondisi normal." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Item</th>
                  <th>Status Defisit</th>
                  <th>Status Biaya</th>
                  <th>Status Investigasi</th>
                  <th>Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.map((a) => (
                  <tr key={a.id}>
                    <td className="ks-tabular">#{a.id}</td>
                    <td>
                      <strong>{a.itemName}</strong>
                      <div className="ks-helper">{a.itemSku}</div>
                    </td>
                    <td><StatusBadge status={a.deficitStatus} /></td>
                    <td><StatusBadge status={a.costStatus} /></td>
                    <td><StatusBadge status={a.investigationStatus} /></td>
                    <td>
                      {a.investigationStatus === "RESOLVED" ? (
                        <span className="ks-helper">{a.reason ?? "Selesai"}</span>
                      ) : (
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                          <input
                            aria-label={`Catatan investigasi anomali ${a.id}`}
                            className="ks-input"
                            style={{ width: "200px" }}
                            placeholder="Catatan akar penyebab..."
                            value={reasonById[a.id] ?? ""}
                            onChange={(e) =>
                              setReasonById((prev) => ({ ...prev, [a.id]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="ks-btn ks-btn-secondary"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            disabled={busy}
                            onClick={() => void handleUpdate(a.id, "INVESTIGATING")}
                          >
                            Investigasi
                          </button>
                          <button
                            type="button"
                            className="ks-btn ks-btn-primary"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            disabled={busy}
                            onClick={() => void handleUpdate(a.id, "RESOLVED")}
                          >
                            Selesaikan
                          </button>
                        </div>
                      )}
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
