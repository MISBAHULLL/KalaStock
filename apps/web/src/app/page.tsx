import Image from "next/image";
import Link from "next/link";
import { InteractiveShowcase } from "../components/landing/interactive-showcase";
import { LandingBelowFold } from "../components/landing/landing-sections";
import { HeroFloatCards } from "../components/landing/mobile-side-reveal";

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
              <HeroFloatCards>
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
              </HeroFloatCards>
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
          PINNED SCROLLTRIGGER STORY STAGE -> INTERACTIVE APP SHOWCASE
         ===================================================================== */}
      <InteractiveShowcase />

      {/* =====================================================================
          SPACIOUS BELOW-THE-FOLD SECTIONS (Framer Motion whileInView)
         ===================================================================== */}
      <LandingBelowFold />
    </div>
  );
}
