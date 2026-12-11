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

interface TeamMemberRow {
  readonly id: string;
  readonly userId: string;
  readonly email: string;
  readonly role: string;
  readonly status: string;
  readonly outletStatus: string | null;
  readonly createdAt: string;
}

interface AuditLogRow {
  readonly id: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly actorId: string | null;
  readonly reason: string | null;
  readonly createdAt: string;
}

const ROLE_OPTIONS = ["OWNER", "MANAGER", "INVENTORY_STAFF", "SALES_STAFF", "STAFF"] as const;

export default function TeamAndAuditPage() {
  const [members, setMembers] = useState<readonly TeamMemberRow[]>([]);
  const [logs, setLogs] = useState<readonly AuditLogRow[]>([]);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [role, setRole] = useState<(typeof ROLE_OPTIONS)[number]>("MANAGER");
  const [pendingMember, setPendingMember] = useState<TeamMemberRow | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [memRes, logRes] = await Promise.all([
        apiFetch<{ items: TeamMemberRow[] }>("/team/members"),
        apiFetch<{ items: AuditLogRow[] }>("/audit-logs?limit=25"),
      ]);
      setMembers(memRes.items);
      setLogs(logRes.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : "Gagal memuat daftar tim & audit log.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError("Email anggota wajib diisi.");
      document.getElementById("invite-email")?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Format email anggota belum valid (contoh: manager@kedaianda.id).");
      document.getElementById("invite-email")?.focus();
      return;
    }
    setEmailError(undefined);
    setBusyAction(true);
    try {
      await apiFetch("/team/invitations", {
        method: "POST",
        body: { email: trimmed, role },
      });
      setEmail("");
      setNotice("Anggota tim berhasil diundang dan dicatat di audit log.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal mengundang anggota.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleConfirmMemberToggle() {
    if (!pendingMember) return;
    const nextStatus = pendingMember.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setError(null);
    setNotice(null);
    setBusyAction(true);
    try {
      await apiFetch(`/team/members/${pendingMember.id}`, {
        method: "PATCH",
        body: { role: pendingMember.role, status: nextStatus },
      });
      setNotice("Perubahan hak akses disimpan (session lama direvoke otomatis).");
      setPendingMember(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? `${err.message} (${err.code})` : "Gagal memperbarui anggota.");
      setPendingMember(null);
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <WorkspaceShell
      pageTitle="Team & Audit Logs"
      subtitle="RBAC granular (Owner, Manager, Inventory, Sales), proteksi Last-Owner, dan jejak audit ter-redaksi"
      headerAction={
        <a href="/api/v1/audit-logs/export" className="ks-btn ks-btn-primary">
          Export Audit CSV
        </a>
      }
    >
      {error ? (
        <AlertBanner tone="danger" title="Akses terbatas atau gagal memuat">
          {error}
        </AlertBanner>
      ) : null}

      {notice ? (
        <AlertBanner tone="success" title="Berhasil">
          {notice}
        </AlertBanner>
      ) : null}

      <section className="ks-card">
        <h2 className="ks-card-title">Undang Anggota Tim</h2>
        <form
          onSubmit={handleInvite}
          noValidate
          style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-start" }}
        >
          <div className="ks-field" style={{ flex: 1, minWidth: "220px" }}>
            <label htmlFor="invite-email">Email Anggota</label>
            <input
              id="invite-email"
              type="email"
              className="ks-input"
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "invite-email-error" : undefined}
              placeholder="manager@kedaianda.id"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(undefined);
              }}
            />
            <FieldError id="invite-email-error" message={emailError} />
          </div>
          <div className="ks-field" style={{ minWidth: "180px" }}>
            <label htmlFor="invite-role">Role RBAC</label>
            <select
              id="invite-role"
              className="ks-input"
              value={role}
              onChange={(e) => setRole(e.target.value as (typeof ROLE_OPTIONS)[number])}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="ks-btn ks-btn-primary"
            disabled={busyAction}
            style={{ marginTop: "24px" }}
          >
            + Undang Anggota
          </button>
        </form>
      </section>

      <section className="ks-card">
        <h2 className="ks-card-title">Daftar Anggota Organisasi</h2>
        {loading ? (
          <p className="ks-helper">Memuat anggota tim...</p>
        ) : members.length === 0 ? (
          <EmptyState title="Belum ada anggota" description="Masuk sebagai Owner untuk mengelola tim." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>{m.email}</td>
                    <td>
                      <StatusBadge status={m.role} />
                    </td>
                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ks-btn ks-btn-secondary"
                        style={{ padding: "5px 10px", fontSize: "12px" }}
                        disabled={busyAction}
                        onClick={() => setPendingMember(m)}
                      >
                        {m.status === "ACTIVE" ? "Suspend" : "Aktifkan"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ks-card">
        <h2 className="ks-card-title">Audit Log Terbaru (Ter-redaksi T42)</h2>
        {logs.length === 0 ? (
          <EmptyState title="Belum ada audit log" description="Aktivitas sensitif seperti perubahan tim, opname, dan koreksi tercatat di sini." />
        ) : (
          <div className="ks-table-wrap">
            <table className="ks-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Aksi</th>
                  <th>Entitas</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="ks-tabular">{l.createdAt.slice(0, 19).replace("T", " ")}</td>
                    <td>
                      <strong>{l.action}</strong>
                    </td>
                    <td className="ks-tabular">
                      {l.entityType} #{l.entityId}
                    </td>
                    <td>{l.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ConfirmDialog
        open={Boolean(pendingMember)}
        tone={pendingMember?.status === "ACTIVE" ? "danger" : "primary"}
        title={
          pendingMember?.status === "ACTIVE"
            ? "Tangguhkan akses anggota?"
            : "Aktifkan kembali anggota?"
        }
        description={
          pendingMember?.status === "ACTIVE"
            ? "Sesi aktif anggota ini akan langsung dihentikan."
            : "Anggota akan kembali mendapat akses sesuai perannya."
        }
        detail={pendingMember ? `${pendingMember.email} · ${pendingMember.role}` : undefined}
        confirmLabel={pendingMember?.status === "ACTIVE" ? "Suspend" : "Aktifkan"}
        busy={busyAction}
        onCancel={() => setPendingMember(null)}
        onConfirm={handleConfirmMemberToggle}
      />
    </WorkspaceShell>
  );
}
