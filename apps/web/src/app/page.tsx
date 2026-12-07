import Link from "next/link";
import { designTokens } from "@kalastock/ui";

export default function HomePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: designTokens.colors.surface,
        color: designTokens.colors.text,
        padding: "48px 24px",
      }}
    >
      <div
        style={{
          maxWidth: "960px",
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
            <span
              aria-hidden="true"
              style={{
                width: "32px",
                height: "32px",
                borderRadius: designTokens.radius.md,
                backgroundColor: designTokens.colors.primary,
                color: designTokens.colors.primaryForeground,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
              }}
            >
              K
            </span>
            <strong style={{ fontSize: "20px" }}>KalaStock</strong>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <Link href="/login" className="ks-btn ks-btn-secondary">
              Masuk
            </Link>
            <Link href="/dashboard" className="ks-btn ks-btn-primary">
              Buka Workspace
            </Link>
          </div>
        </header>

        <section
          className="ks-card"
          style={{
            padding: "40px 32px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <span
            className="ks-badge"
            style={{
              alignSelf: "flex-start",
              backgroundColor: designTokens.colors.primarySoft,
              color: designTokens.colors.primaryStrong,
            }}
          >
            Back-Office SaaS F&amp;B
          </span>
          <h1 style={{ margin: 0, fontSize: "36px", lineHeight: 1.2, color: designTokens.colors.text }}>
            Kendalikan stok bahan baku, resep bertingkat, dan HPP aktual bisnis F&amp;B Anda.
          </h1>
          <p style={{ margin: 0, fontSize: "16px", color: designTokens.colors.muted, maxWidth: "680px" }}>
            Know your stock. Control your costs. Grow your business. Dirancang dengan ledger
            append-only, valuasi WMA presisi desimal, pelacakan stok negatif terpisah, dan
            rekonsiliasi opname yang aman.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "8px" }}>
            <Link href="/login" className="ks-btn ks-btn-primary">
              Mulai &amp; Setup Outlet
            </Link>
            <Link href="/dashboard" className="ks-btn ks-btn-lavender">
              Lihat Dashboard Operasional
            </Link>
          </div>
        </section>

        <section className="ks-grid-metrics">
          <div className="ks-card" style={{ backgroundColor: designTokens.colors.primarySoft }}>
            <strong style={{ color: designTokens.colors.primaryStrong }}>Stok &amp; WMA Presisi</strong>
            <p className="ks-helper" style={{ marginTop: "6px", color: designTokens.colors.textSecondary }}>
              Konversi kemasan otomatis, ledger append-only, dan settlement defisit oldest-first.
            </p>
          </div>
          <div className="ks-card" style={{ backgroundColor: designTokens.colors.secondarySoft }}>
            <strong style={{ color: designTokens.colors.secondaryForeground }}>Resep Bertingkat &amp; HPP</strong>
            <p className="ks-helper" style={{ marginTop: "6px", color: designTokens.colors.textSecondary }}>
              Hingga 5 level sub-resep, batas item STOCKED, dan preview HPP read-only tanpa mutasi.
            </p>
          </div>
          <div className="ks-card" style={{ backgroundColor: designTokens.colors.tertiarySoft }}>
            <strong style={{ color: designTokens.colors.tertiaryForeground }}>Produksi &amp; Opname Aman</strong>
            <p className="ks-helper" style={{ marginTop: "6px", color: designTokens.colors.textSecondary }}>
              Pelacakan yield aktual, waste terpisah, serta deteksi baseline opname kedaluwarsa.
            </p>
          </div>
          <div className="ks-card" style={{ backgroundColor: designTokens.colors.accentSoft }}>
            <strong style={{ color: designTokens.colors.accentForeground }}>Impor CSV POS &amp; Audit</strong>
            <p className="ks-helper" style={{ marginTop: "6px", color: designTokens.colors.textSecondary }}>
              Deduplikasi struk, penanganan item non-stok, dan jejak audit koreksi lengkap.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
