"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertBanner,
  ConfirmDialog,
  EmptyState,
  FieldError,
  StatusBadge,
} from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";
import { ApiClientError, apiFetch } from "../../lib/api-client";

interface NotificationPref {
  readonly outletId: string;
  readonly enabled: boolean;
  readonly digestTime: string;
  readonly channels: {
    readonly inApp: boolean;
    readonly telegram?: {
      readonly enabled: boolean;
      readonly chatId?: string | null;
    };
  };
}

interface NotificationRow {
  readonly id: string;
  readonly businessDate: string;
  readonly notificationType: string;
  readonly payload: {
    readonly lowStockCount: number;
    readonly negativeStockCount: number;
    readonly openAnomalyCount: number;
  };
  readonly deliveries: readonly {
    readonly id: string;
    readonly channel: string;
    readonly status: string;
    readonly attemptCount: number;
    readonly lastError: string | null;
  }[];
}

export default function SettingsPage() {
  const [enabled, setEnabled] = useState(true);
  const [digestTime, setDigestTime] = useState("08:00");
  const [inApp, setInApp] = useState(true);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState("");
  const [chatIdError, setChatIdError] = useState<string | undefined>(undefined);
  const [confirmDigestOpen, setConfirmDigestOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [history, setHistory] = useState<readonly NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [pref, notifRes] = await Promise.all([
        apiFetch<NotificationPref>("/settings/notifications"),
        apiFetch<{ items: NotificationRow[] }>("/notifications?limit=20"),
      ]);
      setEnabled(pref.enabled);
      setDigestTime(pref.digestTime);
      setInApp(pref.channels.inApp);
      setTelegramEnabled(pref.channels.telegram?.enabled ?? false);
      setTelegramChatId(pref.channels.telegram?.chatId ?? "");
      setHistory(notifRes.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : "Gagal memuat pengaturan notifikasi.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (telegramEnabled && !telegramChatId.trim()) {
      setChatIdError("Telegram Chat ID wajib diisi saat kanal Telegram diaktifkan.");
      document.getElementById("tg-chat-id")?.focus();
      return;
    }
    setChatIdError(undefined);
    setBusyAction(true);
    try {
      await apiFetch("/settings/notifications", {
        method: "PATCH",
        body: {
          enabled,
          digestTime,
          channels: {
            inApp,
            telegram: {
              enabled: telegramEnabled,
              chatId: telegramChatId.trim() || null,
            },
          },
        },
      });
      setNotice("Preferensi Daily Digest & kanal notifikasi berhasil disimpan.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal menyimpan preferensi.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleTriggerDigest() {
    setError(null);
    setNotice(null);
    setBusyAction(true);
    try {
      const res = await apiFetch<{ created: boolean; businessDate: string }>(
        "/notifications/digest/run",
        {
          method: "POST",
          body: {},
        },
      );
      setNotice(
        res.created
          ? `Digest harian (${res.businessDate}) berhasil dibuat!`
          : `Digest untuk tanggal bisnis ${res.businessDate} sudah ada (idempoten T30).`,
      );
      setConfirmDigestOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal menjalankan digest.");
      setConfirmDigestOpen(false);
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Settings & Daily Digest"
      subtitle="Jadwal ringkasan harian (1x/hari sesuai timezone outlet) dan integrasi Telegram opt-in"
      headerAction={
        <button
          type="button"
          className="ks-btn ks-btn-primary"
          disabled={busyAction}
          onClick={() => setConfirmDigestOpen(true)}
        >
          Jalankan Digest Sekarang
        </button>
      }
    >
      {error ? (
        <AlertBanner tone="danger" title="Gagal memuat atau menyimpan">
          {error}
        </AlertBanner>
      ) : null}

      {notice ? (
        <AlertBanner tone="success" title="Berhasil">
          {notice}
        </AlertBanner>
      ) : null}

      <section className="ks-card">
        <h2 className="ks-card-title">Preferensi Daily Digest</h2>
        {loading ? (
          <p className="ks-helper">Memuat preferensi...</p>
        ) : (
          <form onSubmit={handleSave} noValidate style={{ display: "grid", gap: "14px", maxWidth: "520px" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontSize: "14px" }}>
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              <span>Aktifkan Daily Digest Harian</span>
            </label>

            <div className="ks-field">
              <label htmlFor="digest-time">Waktu Pengiriman (HH:MM waktu lokal outlet)</label>
              <input
                id="digest-time"
                type="time"
                className="ks-input"
                value={digestTime}
                onChange={(e) => setDigestTime(e.target.value)}
              />
            </div>

            <label style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontSize: "14px" }}>
              <input type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} />
              <span>Kanal In-App Notification</span>
            </label>

            <label style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontSize: "14px" }}>
              <input
                type="checkbox"
                checked={telegramEnabled}
                onChange={(e) => setTelegramEnabled(e.target.checked)}
              />
              <span>Aktifkan Kanal Telegram (Opt-In)</span>
            </label>

            {telegramEnabled ? (
              <div className="ks-field">
                <label htmlFor="tg-chat-id">Telegram Chat ID</label>
                <input
                  id="tg-chat-id"
                  className="ks-input"
                  aria-invalid={Boolean(chatIdError)}
                  aria-describedby={chatIdError ? "tg-chat-id-error" : undefined}
                  placeholder="Contoh: 987654321"
                  value={telegramChatId}
                  onChange={(e) => {
                    setTelegramChatId(e.target.value);
                    if (chatIdError) setChatIdError(undefined);
                  }}
                />
                <FieldError id="tg-chat-id-error" message={chatIdError} />
              </div>
            ) : null}

            <div>
              <button type="submit" className="ks-btn ks-btn-primary">
                Simpan Pengaturan
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="ks-card">
        <h2 className="ks-card-title">Riwayat Daily Digest &amp; Status Delivery</h2>
        {history.length === 0 ? (
          <EmptyState
            title="Belum ada riwayat digest"
            description="Klik 'Jalankan Digest Sekarang' untuk membuat ringkasan operasional hari ini."
          />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>Tanggal Bisnis</th>
                  <th>Ringkasan Alert</th>
                  <th>Pengiriman</th>
                </tr>
              </thead>
              <tbody>
                {history.map((n) => (
                  <tr key={n.id}>
                    <td className="ks-tabular">
                      <strong>{n.businessDate}</strong>
                    </td>
                    <td className="ks-tabular">
                      Rendah: {n.payload.lowStockCount} · Negatif: {n.payload.negativeStockCount} · Anomali:{" "}
                      {n.payload.openAnomalyCount}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {n.deliveries.map((d) => (
                          <StatusBadge key={d.id} status={`${d.channel}: ${d.status}`} />
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ConfirmDialog
        open={confirmDigestOpen}
        tone="primary"
        title="Jalankan daily digest sekarang?"
        description="Ringkasan stok dan anomali hari ini akan dikirim ke kanal aktif."
        confirmLabel="Jalankan"
        busy={busyAction}
        onCancel={() => setConfirmDigestOpen(false)}
        onConfirm={handleTriggerDigest}
      />
    </WorkspaceShell>
  );
}
