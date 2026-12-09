import Link from "next/link";
import { designTokens } from "@kalastock/ui";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Setup Katalog & Resep Bertingkat",
    desc: "Daftarkan bahan baku, konversi kemasan (karton/pack ke gram/ml), dan resep bertingkat hingga 5 level dengan batas item STOCKED.",
    bg: designTokens.colors.primarySoft,
    accent: designTokens.colors.primaryStrong,
  },
  {
    step: "02",
    title: "Catat Pembelian & Produksi Dapur",
    desc: "Penerimaan supplier memperbarui valuasi WMA otomatis, sementara produksi batch menghitung biaya per output aktual dan residu buku.",
    bg: designTokens.colors.secondarySoft,
    accent: designTokens.colors.secondaryForeground,
  },
  {
    step: "03",
    title: "Impor Penjualan POS & Settlement Otomatis",
    desc: "Penjualan tidak pernah diblokir saat stok telat diinput. Saat nota pembelian datang, defisit terlama dilunasi otomatis dengan penyesuaian HPP terpisah.",
    bg: designTokens.colors.tertiarySoft,
    accent: designTokens.colors.tertiaryForeground,
  },
  {
    step: "04",
    title: "Opname Aman, Simulator HPP & Digest Harian",
    desc: "Stok opname dengan proteksi konflik versi, simulasi what-if HPP tanpa mutasi stok, ekspor CSV aman, serta digest harian via in-app & Telegram.",
    bg: designTokens.colors.accentSoft,
    accent: designTokens.colors.accentForeground,
  },
] as const;

export default function HomePage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: designTokens.colors.surface,
        color: designTokens.colors.text,
      }}
    >
      <a href="#landing-main" className="ks-skip-link">
        Lewati ke konten utama
      </a>

      <div
        style={{
          maxWidth: "1040px",
          margin: "0 auto",
          padding: "28px 20px 56px",
          display: "flex",
          flexDirection: "column",
          gap: "28px",
        }}
      >
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <Link href="/" className="ks-brand" style={{ padding: 0 }}>
            <span className="ks-brand-mark" aria-hidden="true">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m12 2 9 5-9 5-9-5 9-5Z" />
                <path d="m3 12 9 5 9-5" />
                <path d="m3 17 9 5 9-5" />
              </svg>
            </span>
            <span>kalastock</span>
          </Link>

          <nav aria-label="Navigasi landing" style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link href="/ui-kit" className="ks-btn ks-btn-secondary">
              UI Kit
            </Link>
            <Link href="/login" className="ks-btn ks-btn-secondary">
              Masuk
            </Link>
            <Link href="/dashboard" className="ks-btn ks-btn-primary">
              Buka Workspace
            </Link>
          </nav>
        </header>

        <main id="landing-main" tabIndex={-1} style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
          {/* Hero */}
          <section
            className="ks-card"
            style={{
              padding: "40px 32px",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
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
              B2B Back-Office SaaS untuk Bisnis F&amp;B
            </span>

            <h1
              style={{
                margin: 0,
                fontSize: "clamp(28px, 4.5vw, 42px)",
                lineHeight: 1.15,
                letterSpacing: "-0.02em",
                color: designTokens.colors.text,
                maxWidth: "780px",
              }}
            >
              Kendalikan stok bahan baku, resep bertingkat, dan HPP aktual bisnis F&amp;B Anda.
            </h1>

            <p
              style={{
                margin: 0,
                fontSize: "16px",
                color: designTokens.colors.muted,
                maxWidth: "680px",
              }}
            >
              Know your stock. Control your costs. Grow your business. Dibangun di atas ledger
              append-only, valuasi WMA presisi desimal, pelunasan stok negatif otomatis, dan
              isolasi data multi-tenant Row-Level Security.
            </p>

            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "6px" }}>
              <Link href="/login" className="ks-btn ks-btn-primary">
                Mulai &amp; Setup Outlet
              </Link>
              <Link href="/dashboard" className="ks-btn ks-btn-lavender">
                Lihat Dashboard Operasional
              </Link>
              <Link href="/reports" className="ks-btn ks-btn-secondary">
                Coba Cost Simulator
              </Link>
            </div>
          </section>

          {/* 4 Pastel Pillar Highlights */}
          <section aria-label="Ringkasan keunggulan" className="ks-grid-kpi">
            <div className="ks-kpi-tile" data-variant="peach">
              <span className="ks-kpi-label">Ledger &amp; Valuasi</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Append-Only WMA
              </span>
              <span className="ks-kpi-meta">
                Presisi desimal 50 digit tanpa drift float &amp; rekonsiliasi T40.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lavender">
              <span className="ks-kpi-label">Resep &amp; HPP</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Nested BOM 5 Level
              </span>
              <span className="ks-kpi-meta">
                Versioning historis, batas item STOCKED, &amp; simulator read-only.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lime">
              <span className="ks-kpi-label">Stok Negatif</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Settlement Oldest-First
              </span>
              <span className="ks-kpi-meta">
                Penjualan tetap jalan, penyesuaian biaya terpisah &amp; transparan.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="sky">
              <span className="ks-kpi-label">Keamanan &amp; Tim</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                PostgreSQL RLS + RBAC
              </span>
              <span className="ks-kpi-meta">
                Redaksi biaya untuk staff, audit log ter-redaksi, &amp; CSV formula-safe.
              </span>
            </div>
          </section>

          {/* Operational Workflow */}
          <section className="ks-card" aria-label="Alur kerja KalaStock">
            <h2 className="ks-card-title">Alur Kerja Operasional Harian</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "14px",
              }}
            >
              {WORKFLOW_STEPS.map((item) => (
                <article
                  key={item.step}
                  style={{
                    backgroundColor: item.bg,
                    borderRadius: designTokens.radius.lg,
                    padding: "18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span
                    className="ks-tabular"
                    style={{ fontSize: "12px", fontWeight: 800, color: item.accent }}
                  >
                    LANGKAH {item.step}
                  </span>
                  <h3 style={{ margin: 0, fontSize: "16px", color: designTokens.colors.text }}>
                    {item.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: "13px", color: designTokens.colors.textSecondary }}>
                    {item.desc}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </main>

        <footer
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "13px",
            color: designTokens.colors.muted,
            borderTop: `1px solid ${designTokens.colors.border}`,
            paddingTop: "18px",
          }}
        >
          <span>© 2026 KalaStock — Smart Inventory &amp; Recipe Costing for F&amp;B</span>
          <span>WCAG 2.2 AA · Multi-Tenant PostgreSQL 17 RLS · Zero-Float Decimal Ledger</span>
        </footer>
      </div>
    </div>
  );
}
