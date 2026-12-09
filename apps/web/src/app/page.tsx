import Image from "next/image";
import Link from "next/link";
import { designTokens } from "@kalastock/ui";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Setup Katalog & Resep",
    desc: "Daftarkan bahan baku, konversi kemasan (karton/pack ke gram/ml), dan resep bertingkat hingga 5 level dengan batas item STOCKED.",
    bg: designTokens.colors.primarySoft,
    accent: designTokens.colors.primaryStrong,
  },
  {
    step: "02",
    title: "Pembelian & Produksi",
    desc: "Penerimaan supplier memperbarui WMA otomatis; batch produksi dapur menghitung biaya per output aktual beserta residu nilai buku.",
    bg: designTokens.colors.secondarySoft,
    accent: designTokens.colors.secondaryForeground,
  },
  {
    step: "03",
    title: "POS CSV & Settlement",
    desc: "Penjualan tidak pernah diblokir saat nota terlambat. Saat pembelian masuk, defisit tertua dilunasi otomatis dengan penyesuaian HPP terpisah.",
    bg: designTokens.colors.tertiarySoft,
    accent: designTokens.colors.tertiaryForeground,
  },
  {
    step: "04",
    title: "Opname, Simulator & Digest",
    desc: "Stok opname dengan proteksi konflik versi, simulator HPP read-only, ekspor CSV aman formula, serta digest harian in-app & Telegram.",
    bg: designTokens.colors.accentSoft,
    accent: designTokens.colors.accentForeground,
  },
] as const;

export default function HomePage() {
  return (
    <div className="ks-lp-root">
      <a href="#landing-main" className="ks-skip-link">
        Lewati ke konten utama
      </a>

      {/* =====================================================================
          HERO CANVAS — Pastel Sky-to-Lime Editorial Composition
         ===================================================================== */}
      <section className="ks-lp-hero" aria-label="Hero KalaStock">
        {/* Atmospheric 3D Edge Clouds */}
        <Image
          src="/awan_3d.png"
          alt=""
          width={2336}
          height={1752}
          sizes="300px"
          aria-hidden="true"
          className="ks-lp-edge-cloud-left ks-lp-float-slow"
        />
        <Image
          src="/awan_3d.png"
          alt=""
          width={2336}
          height={1752}
          sizes="370px"
          aria-hidden="true"
          className="ks-lp-edge-cloud-right ks-lp-float-slow"
        />

        <div className="ks-lp-container">
          {/* Top Navigation Bar */}
          <header className="ks-lp-nav">
            <Link href="/" className="ks-lp-brand">
              <Image src="/logo.png" alt="Logo KalaStock" width={34} height={31} priority />
              <span>kalastock</span>
            </Link>

            <nav className="ks-lp-nav-links" aria-label="Navigasi landing">
              <a href="#fitur">Fitur</a>
              <a href="#hpp">HPP &amp; Resep</a>
              <a href="#alur">Alur Kerja</a>
              <Link href="/ui-kit">UI Kit</Link>
            </nav>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Link
                href="/login"
                style={{
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "var(--ks-primary-foreground)",
                  padding: "8px 12px",
                }}
              >
                Masuk
              </Link>
              <Link href="/login" className="ks-lp-pill-cta">
                Mulai Gratis
              </Link>
            </div>
          </header>

          {/* Centerpiece Visual Stage */}
          <main id="landing-main" tabIndex={-1}>
            <div className="ks-lp-stage">
              {/* Playful 2D Doodle Clouds */}
              <Image
                src="/awan_2d.png"
                alt=""
                width={2048}
                height={2048}
                sizes="112px"
                aria-hidden="true"
                className="ks-lp-doodle-left ks-lp-float-slow"
              />
              <Image
                src="/awan_2d.png"
                alt=""
                width={2048}
                height={2048}
                sizes="96px"
                aria-hidden="true"
                className="ks-lp-doodle-right ks-lp-float"
              />

              {/* Giant Condensed Display Headline */}
              <h1 className="ks-lp-headline">
                YOUR F&amp;B
                <span className="ks-lp-headline-accent">MARGIN FREEDOM</span>
              </h1>

              {/* Centerpiece Coffee Sacks on Cloud + Floating Pill CTA */}
              <div className="ks-lp-centerpiece">
                <Image
                  src="/kopi_awan.png"
                  alt="Karung biji kopi di atas awan melambangkan manajemen stok bahan baku F&B KalaStock"
                  width={2336}
                  height={1752}
                  sizes="(max-width: 680px) 92vw, 610px"
                  priority
                  className="ks-lp-coffee-cloud ks-lp-float"
                />

                <div className="ks-lp-center-cta">
                  <Link href="/dashboard" className="ks-lp-pill-cta ks-lp-pill-cta-lg">
                    <span>Mulai Sekarang</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              {/* Left & Right Floating Dark-Ink Bento Cards */}
              <div className="ks-lp-float-cards" aria-label="Pratinjau metrik operasional KalaStock">
                {/* Left Stack: Potong Stok Gramasi + Margin Bahan */}
                <div className="ks-lp-card-left-stack">
                  <div className="ks-lp-dark-card">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "var(--ks-primary)",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 9999,
                          backgroundColor: "var(--ks-primary)",
                        }}
                      />
                      Potong Stok Gramasi
                    </div>
                    <p
                      className="ks-tabular"
                      style={{
                        margin: "6px 0 0",
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "#FFFFFF",
                      }}
                    >
                      −18 g Kopi · −150 ml Susu
                    </p>
                  </div>

                  <div className="ks-lp-dark-card">
                    <span className="ks-lp-dark-card-muted">Estimasi Margin Bahan</span>
                    <div
                      className="ks-tabular"
                      style={{
                        fontSize: "30px",
                        fontWeight: 800,
                        lineHeight: 1.15,
                        color: "var(--ks-primary)",
                        marginTop: "2px",
                      }}
                    >
                      64,5%
                    </div>

                    <div className="ks-lp-avatar-row">
                      <div className="ks-lp-avatar-stack" aria-hidden="true">
                        <span
                          className="ks-lp-mini-avatar"
                          style={{ backgroundColor: "var(--ks-tertiary)" }}
                        >
                          O
                        </span>
                        <span
                          className="ks-lp-mini-avatar"
                          style={{ backgroundColor: "var(--ks-secondary)" }}
                        >
                          M
                        </span>
                        <span
                          className="ks-lp-mini-avatar"
                          style={{ backgroundColor: "var(--ks-accent)" }}
                        >
                          S
                        </span>
                      </div>
                      <span className="ks-lp-dark-card-muted">
                        <strong style={{ color: "#FFFFFF" }}>Ledger T40</strong>
                        <br />
                        100% Konsisten
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Card: HPP Terkunci + Perched Doodle Bird */}
                <div className="ks-lp-card-right-wrap">
                  <Image
                    src="/burung.png"
                    alt=""
                    width={2048}
                    height={2048}
                    sizes="92px"
                    aria-hidden="true"
                    className="ks-lp-bird-perch"
                  />

                  <div className="ks-lp-dark-card">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <span className="ks-lp-dark-card-muted" style={{ fontWeight: 600 }}>
                        HPP Terkunci
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          padding: "2px 9px",
                          borderRadius: "9999px",
                          backgroundColor: "var(--ks-primary)",
                          color: "var(--ks-primary-foreground)",
                        }}
                      >
                        Aktif
                      </span>
                    </div>

                    <div
                      className="ks-tabular"
                      style={{
                        fontSize: "24px",
                        fontWeight: 800,
                        color: "#FFFFFF",
                        marginTop: "6px",
                      }}
                    >
                      Rp7.800
                    </div>
                    <div className="ks-lp-dark-card-muted">Food Cost / Porsi · WMA Aktual</div>

                    <div className="ks-lp-subcard-pastel">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: "10px",
                            backgroundColor: "#FFFFFF",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            boxShadow: "var(--ks-shadow-xs)",
                          }}
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#3F6212"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
                            <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
                            <line x1="6" y1="2" x2="6" y2="4" />
                            <line x1="10" y1="2" x2="10" y2="4" />
                            <line x1="14" y1="2" x2="14" y2="4" />
                          </svg>
                        </span>
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: "9999px",
                            backgroundColor: "rgba(255,255,255,0.72)",
                            color: "#172019",
                          }}
                        >
                          Resep v1
                        </span>
                      </div>

                      <div>
                        <div style={{ fontSize: "15px", fontWeight: 800 }}>Es Kopi Susu</div>
                        <div style={{ fontSize: "11px", opacity: 0.8 }}>
                          Read-Only Nested BOM
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Hero Statement */}
            <h2 className="ks-lp-hero-tagline">
              Kendalikan stok bahan baku, gramasi, dan HPP otomatis dari setiap porsi yang terjual.
            </h2>
            <p className="ks-lp-hero-sub">
              Dirancang khusus untuk kafe, bakery, dan restoran: ledger append-only presisi desimal,
              pelunasan stok negatif otomatis, dan isolasi multi-tenant PostgreSQL 17 RLS.
            </p>
          </main>
        </div>
      </section>

      {/* =====================================================================
          BELOW-THE-FOLD SECTIONS — Clean Modern Minimal Pastel Bento
         ===================================================================== */}
      <div className="ks-lp-sections">
        {/* 1. Fitur Utama (4 Pastel Pillars) */}
        <section id="fitur" aria-label="Fitur utama KalaStock" className="ks-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "18px",
            }}
          >
            <div>
              <span
                className="ks-badge"
                style={{
                  backgroundColor: "var(--ks-primary-soft)",
                  color: "var(--ks-primary-strong)",
                  marginBottom: "8px",
                }}
              >
                Arsitektur Ledger F&amp;B
              </span>
              <h2 className="ks-card-title" style={{ margin: 0, fontSize: "22px" }}>
                Empat Pilar Kontrol Biaya &amp; Persediaan
              </h2>
            </div>
            <Link href="/dashboard" className="ks-btn ks-btn-secondary">
              Buka Dashboard →
            </Link>
          </div>

          <div className="ks-grid-kpi">
            <div className="ks-kpi-tile" data-variant="peach">
              <span className="ks-kpi-label">Ledger &amp; Valuasi</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Append-Only WMA
              </span>
              <span className="ks-kpi-meta">
                Kalkulasi desimal 50 digit tanpa drift float &amp; verifikasi konsistensi ledger T40.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lavender">
              <span className="ks-kpi-label">Resep &amp; HPP</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Nested BOM 5 Level
              </span>
              <span className="ks-kpi-meta">
                Versioning historis, batas item STOCKED, dan Cost Simulator read-only tanpa mutasi.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="lime">
              <span className="ks-kpi-label">Stok Negatif</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                Settlement Oldest-First
              </span>
              <span className="ks-kpi-meta">
                Penjualan tetap jalan saat nota telat; selisih biaya tercatat terpisah tanpa timpa snapshot.
              </span>
            </div>

            <div className="ks-kpi-tile" data-variant="sky">
              <span className="ks-kpi-label">Keamanan &amp; Tim</span>
              <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                PostgreSQL RLS + RBAC
              </span>
              <span className="ks-kpi-meta">
                Role granular Owner/Manager/Inventory/Sales, redaksi biaya staff, &amp; CSV formula-safe.
              </span>
            </div>
          </div>
        </section>

        {/* 2. HPP & Cost Simulator Highlight */}
        <section id="hpp" aria-label="HPP dan Cost Simulator" className="ks-lp-split">
          <div className="ks-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "16px" }}>
            <div>
              <span
                className="ks-badge"
                style={{
                  backgroundColor: "var(--ks-secondary-soft)",
                  color: "var(--ks-secondary-foreground)",
                  marginBottom: "10px",
                }}
              >
                Transparansi HPP
              </span>
              <h2 className="ks-card-title" style={{ fontSize: "22px", marginBottom: "8px" }}>
                Pisahkan Original vs Adjusted COGS Secara Jujur
              </h2>
              <p className="ks-helper" style={{ margin: 0, fontSize: "14px", color: "var(--ks-text-secondary)" }}>
                Saat harga susu naik atau nota pembelian masuk terlambat, KalaStock tidak pernah
                menulis ulang histori penjualan lama. Penyesuaian biaya dicatat terpisah dan dapat
                disimulasikan lewat Cost Simulator tanpa mengubah stok satu gram pun.
              </p>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <Link href="/reports" className="ks-btn ks-btn-primary">
                Coba Cost Simulator
              </Link>
              <Link href="/recipes" className="ks-btn ks-btn-lavender">
                Lihat Resep &amp; BOM
              </Link>
            </div>
          </div>

          <div className="ks-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <h3 className="ks-card-title" style={{ margin: 0 }}>
              Status Kelengkapan Biaya Real-Time
            </h3>
            <div className="ks-status-stack">
              <div className="ks-status-pill-row" data-tone="success">
                <span>Biaya Final (WMA Aktual)</span>
                <span className="ks-tabular">FINAL</span>
              </div>
              <div className="ks-status-pill-row" data-tone="warning">
                <span>Biaya Sementara (Menunggu Nota)</span>
                <span className="ks-tabular">PROVISIONAL</span>
              </div>
              <div className="ks-status-pill-row" data-tone="danger">
                <span>Biaya Belum Lengkap (Margin Ditahan)</span>
                <span className="ks-tabular">UNCOSTED</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Alur Kerja 4 Langkah */}
        <section id="alur" aria-label="Alur kerja KalaStock" className="ks-card">
          <h2 className="ks-card-title" style={{ fontSize: "22px" }}>
            Alur Kerja Operasional Harian
          </h2>
          <div className="ks-lp-workflow-grid">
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

        {/* 4. Closing Pastel CTA */}
        <section
          className="ks-card"
          style={{
            background: "linear-gradient(135deg, #edf8d0 0%, #daf39f 50%, #cce7f5 100%)",
            border: "1px solid rgba(23, 32, 25, 0.1)",
            padding: "32px 28px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "18px",
          }}
        >
          <div style={{ maxWidth: "600px" }}>
            <h2 style={{ margin: 0, fontSize: "24px", color: "var(--ks-primary-foreground)" }}>
              Siap rapikan stok dan margin kedai Anda hari ini?
            </h2>
            <p style={{ margin: "6px 0 0", fontSize: "14px", color: "var(--ks-text-secondary)" }}>
              Mulai dari akun demo lokal Kopi Kala Kemang atau buat organisasi &amp; outlet baru dalam hitungan menit.
            </p>
          </div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link href="/login" className="ks-btn" style={{ backgroundColor: "#172019", color: "#FFFFFF" }}>
              Daftar &amp; Setup Outlet
            </Link>
            <Link href="/dashboard" className="ks-btn ks-btn-secondary">
              Buka Workspace
            </Link>
          </div>
        </section>

        {/* Footer */}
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
