"use client";

import { useEffect, useState } from "react";
import {
  AlertBanner,
  ConfirmDialog,
  EmptyState,
  FieldError,
  SectionCard,
  StatusBadge,
} from "../../components/ui-primitives";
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
  const [reasonErrorById, setReasonErrorById] = useState<Record<string, string>>({});
  const [pendingResolve, setPendingResolve] = useState<AnomalyView | null>(null);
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
      setReasonErrorById((prev) => ({
        ...prev,
        [id]: "Masukkan alasan investigasi minimal 3 karakter.",
      }));
      return;
    }
    setReasonErrorById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiFetch(`/anomalies/${id}/investigate`, {
        method: "PATCH",
        body: { investigationStatus: nextStatus, reason },
      });
      setMessage(`Anomali #${id} diperbarui menjadi ${nextStatus} dan dicatat di audit log.`);
      setPendingResolve(null);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memperbarui anomali.");
      setPendingResolve(null);
    } finally {
      setBusy(false);
    }
  }

  function requestResolve(anomaly: AnomalyView) {
    const reason = (reasonById[anomaly.id] ?? "").trim();
    if (reason.length < 3) {
      setReasonErrorById((prev) => ({
        ...prev,
        [anomaly.id]: "Isi catatan akar penyebab minimal 3 karakter sebelum menyelesaikan.",
      }));
      return;
    }
    setPendingResolve(anomaly);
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
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                            <input
                              aria-label={`Catatan investigasi anomali ${a.id}`}
                              aria-invalid={Boolean(reasonErrorById[a.id])}
                              className="ks-input"
                              style={{ width: "200px" }}
                              placeholder="Catatan akar penyebab..."
                              value={reasonById[a.id] ?? ""}
                              onChange={(e) => {
                                setReasonById((prev) => ({ ...prev, [a.id]: e.target.value }));
                                if (reasonErrorById[a.id]) {
                                  setReasonErrorById((prev) => {
                                    const next = { ...prev };
                                    delete next[a.id];
                                    return next;
                                  });
                                }
                              }}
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
                              onClick={() => requestResolve(a)}
                            >
                              Selesaikan
                            </button>
                          </div>
                          <FieldError message={reasonErrorById[a.id]} />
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
      <ConfirmDialog
        open={Boolean(pendingResolve)}
        tone="warning"
        title="Tandai anomali selesai?"
        description="Status investigasi akan ditutup permanen di audit log."
        detail={pendingResolve ? `#${pendingResolve.id} · ${pendingResolve.itemName}` : undefined}
        confirmLabel="Selesaikan"
        busy={busy}
        onCancel={() => setPendingResolve(null)}
        onConfirm={() => {
          if (pendingResolve) {
            return handleUpdate(pendingResolve.id, "RESOLVED");
          }
        }}
      />
    </WorkspaceShell>
  );
}
