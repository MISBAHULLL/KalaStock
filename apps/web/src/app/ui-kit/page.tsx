import {
  computeContrastRatio,
  designTokens,
  formatIdrFromDecimalString,
  formatQuantityWithUnit,
  meetsWcagAA,
} from "@kalastock/ui";
import { AlertBanner, StatusBadge } from "../../components/ui-primitives";
import { WorkspaceShell } from "../../components/workspace-shell";

const TOKEN_SWATCHES = [
  {
    name: "Primary (Lime)",
    bg: designTokens.colors.primary,
    fg: designTokens.colors.primaryForeground,
  },
  {
    name: "Primary Strong on Card",
    bg: designTokens.colors.card,
    fg: designTokens.colors.primaryStrong,
  },
  {
    name: "Secondary (Lavender)",
    bg: designTokens.colors.secondary,
    fg: designTokens.colors.secondaryForeground,
  },
  {
    name: "Tertiary (Peach)",
    bg: designTokens.colors.tertiary,
    fg: designTokens.colors.tertiaryForeground,
  },
  {
    name: "Accent (Sky Blue)",
    bg: designTokens.colors.accent,
    fg: designTokens.colors.accentForeground,
  },
  {
    name: "Success Badge",
    bg: designTokens.colors.successBg,
    fg: designTokens.colors.successText,
  },
  {
    name: "Warning Badge",
    bg: designTokens.colors.warningBg,
    fg: designTokens.colors.warningText,
  },
  {
    name: "Danger Badge",
    bg: designTokens.colors.dangerBg,
    fg: designTokens.colors.dangerText,
  },
] as const;

export default function UiKitPage() {
  return (
    <WorkspaceShell
      pageTitle="KalaStock UI Kit & WCAG 2.2 AA Audit"
      subtitle="Living component catalog & verifikasi rasio kontras otomatis dari @kalastock/ui"
    >
      <section className="ks-card">
        <h2 className="ks-card-title">Color Tokens &amp; Kontras WCAG 2.2 AA (≥ 4.5:1)</h2>
        <div className="ks-grid-kpi">
          {TOKEN_SWATCHES.map((swatch) => {
            const ratio = computeContrastRatio(swatch.fg, swatch.bg);
            const pass = meetsWcagAA(swatch.fg, swatch.bg, false);
            return (
              <div
                key={swatch.name}
                style={{
                  backgroundColor: swatch.bg,
                  color: swatch.fg,
                  borderRadius: designTokens.radius.lg,
                  padding: "16px",
                  border: `1px solid ${designTokens.colors.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <strong style={{ fontSize: "14px" }}>{swatch.name}</strong>
                <span className="ks-tabular" style={{ fontSize: "12px" }}>
                  FG {swatch.fg} · BG {swatch.bg}
                </span>
                <span className="ks-tabular" style={{ fontSize: "12px", fontWeight: 700 }}>
                  Kontras {ratio}:1 — {pass ? "PASS AA ✓" : "FAIL"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="ks-card">
        <h2 className="ks-card-title">Buttons, Status Badges &amp; Decimal Formatters</h2>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
          <button type="button" className="ks-btn ks-btn-primary">
            Primary Action
          </button>
          <button type="button" className="ks-btn ks-btn-lavender">
            Lavender Action
          </button>
          <button type="button" className="ks-btn ks-btn-secondary">
            Secondary Action
          </button>
          <button type="button" className="ks-btn ks-btn-danger">
            Danger Action
          </button>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
          <StatusBadge status="FINAL" />
          <StatusBadge status="PROVISIONAL" />
          <StatusBadge status="UNCOSTED" />
          <StatusBadge status="OPEN" />
          <StatusBadge status="RESOLVED" />
        </div>

        <p className="ks-helper ks-tabular" style={{ margin: 0 }}>
          Contoh formatter desimal murni: <strong>{formatIdrFromDecimalString("8450250.50")}</strong> ·{" "}
          <strong>{formatIdrFromDecimalString(null)}</strong> ·{" "}
          <strong>{formatQuantityWithUnit("-150.500000", "ml")}</strong>
        </p>
      </section>

      <section className="ks-card" style={{ display: "grid", gap: "12px" }}>
        <h2 className="ks-card-title" style={{ margin: 0 }}>
          Alert Banners
        </h2>
        <AlertBanner tone="success" title="Ledger Konsisten">
          Semua saldo proyeksi cocok 100% dengan SUM(stock_movements).
        </AlertBanner>
        <AlertBanner tone="warning" title="Biaya Provisional">
          Terdapat penjualan dengan stok negatif yang menunggu pelunasan nota supplier.
        </AlertBanner>
        <AlertBanner tone="danger" title="Konflik Opname (409)">
          Saldo berubah sejak baseline dicatat. Silakan buat sesi hitung ulang.
        </AlertBanner>
      </section>
    </WorkspaceShell>
  );
}
