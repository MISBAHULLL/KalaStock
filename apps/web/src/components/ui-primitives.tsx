"use client";

import type { ReactNode } from "react";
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
