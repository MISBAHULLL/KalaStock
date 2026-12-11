"use client";

import { useEffect, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, LogOut } from "lucide-react";
import { getStatusLabel, type SemanticTone } from "@kalastock/ui";

export function StatusBadge({ status }: { readonly status: string }) {
  const meta = getStatusLabel(status);
  return (
    <span className="ks-badge" data-tone={meta.tone}>
      {meta.label}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  helper,
  tone,
}: {
  readonly label: string;
  readonly value: string;
  readonly helper?: string;
  readonly tone?: SemanticTone;
}) {
  return (
    <div className="ks-card" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--ks-muted)" }}>{label}</span>
      <span
        className="ks-tabular"
        style={{
          fontSize: "24px",
          fontWeight: 700,
          color:
            tone === "danger"
              ? "var(--ks-danger-text)"
              : tone === "warning"
                ? "var(--ks-warning-text)"
                : tone === "success"
                  ? "var(--ks-success-text)"
                  : "var(--ks-text)",
        }}
      >
        {value}
      </span>
      {helper ? <span className="ks-helper">{helper}</span> : null}
    </div>
  );
}

export function AlertBanner({
  tone,
  title,
  children,
}: {
  readonly tone: Exclude<SemanticTone, "neutral">;
  readonly title?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      className="ks-alert"
      data-tone={tone}
      role={tone === "danger" ? "alert" : "status"}
      aria-live="polite"
    >
      {title ? <strong style={{ display: "block", marginBottom: "2px" }}>{title}</strong> : null}
      <div>{children}</div>
    </div>
  );
}

export function FieldError({
  id,
  message,
}: {
  readonly id?: string | undefined;
  readonly message?: string | undefined;
}) {
  if (!message) return null;
  return (
    <span id={id} role="alert" className="ks-field-error">
      <AlertCircle size={13} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span>{message}</span>
    </span>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  detail,
  confirmLabel = "Lanjutkan",
  cancelLabel = "Batal",
  tone = "warning",
  icon,
  busy = false,
  onConfirm,
  onCancel,
}: {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly detail?: string | undefined;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly tone?: "danger" | "warning" | "primary" | undefined;
  readonly icon?: "logout" | "warning" | "danger" | "check" | undefined;
  readonly busy?: boolean | undefined;
  readonly onConfirm: () => void | Promise<void>;
  readonly onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const resolvedIcon = icon ?? (tone === "danger" ? "danger" : tone === "primary" ? "check" : "warning");

  return (
    <div
      className="ks-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div
        className="ks-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ks-confirm-title"
        aria-describedby="ks-confirm-desc"
      >
        <div className="ks-modal-head">
          <span className="ks-modal-icon" data-tone={tone} aria-hidden="true">
            {resolvedIcon === "logout" ? (
              <LogOut size={19} strokeWidth={2} />
            ) : resolvedIcon === "check" ? (
              <CheckCircle2 size={19} strokeWidth={2} />
            ) : resolvedIcon === "danger" ? (
              <AlertTriangle size={19} strokeWidth={2} />
            ) : (
              <AlertCircle size={19} strokeWidth={2} />
            )}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="ks-confirm-title" className="ks-modal-title">
              {title}
            </h2>
            <p id="ks-confirm-desc" className="ks-modal-desc">
              {description}
            </p>
            {detail ? <p className="ks-modal-detail ks-tabular">{detail}</p> : null}
          </div>
        </div>

        <div className="ks-modal-actions">
          <button
            type="button"
            className="ks-btn ks-btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === "danger" ? "ks-btn ks-btn-danger-pastel" : "ks-btn ks-btn-primary"}
            disabled={busy}
            onClick={() => void onConfirm()}
          >
            {busy ? "Memproses..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="ks-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>{title}</h2>
          {description ? (
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--ks-muted)" }}>
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({
  title,
  description,
}: {
  readonly title: string;
  readonly description: string;
}) {
  return (
    <div
      style={{
        padding: "28px 16px",
        textAlign: "center",
        border: "1px dashed var(--ks-border)",
        borderRadius: "var(--ks-radius-md)",
        color: "var(--ks-muted)",
      }}
    >
      <p style={{ margin: 0, fontWeight: 600, color: "var(--ks-text)" }}>{title}</p>
      <p style={{ margin: "6px 0 0", fontSize: "13px" }}>{description}</p>
    </div>
  );
}
