"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { designTokens } from "@kalastock/ui";

gsap.registerPlugin(ScrollTrigger);

const PILLARS = [
  {
    variant: "peach",
    label: "Ledger & Valuasi",
    title: "Append-Only WMA",
    desc: "Kalkulasi desimal 50 digit tanpa drift float & verifikasi konsistensi ledger T40.",
  },
  {
    variant: "lavender",
    label: "Resep & HPP",
    title: "Nested BOM 5 Level",
    desc: "Versioning historis, batas item STOCKED, dan Cost Simulator read-only tanpa mutasi.",
  },
  {
    variant: "lime",
    label: "Stok Negatif",
    title: "Settlement Oldest-First",
    desc: "Penjualan tetap jalan saat nota telat; selisih biaya tercatat terpisah tanpa timpa snapshot.",
  },
  {
    variant: "sky",
    label: "Keamanan & Tim",
    title: "PostgreSQL RLS + RBAC",
    desc: "Role granular Owner/Manager/Inventory/Sales, redaksi biaya staff, & CSV formula-safe.",
  },
] as const;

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

export function LandingBelowFold() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const pillarsGridRef = useRef<HTMLDivElement | null>(null);
  const workflowSectionRef = useRef<HTMLElement | null>(null);
  const workflowLineRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      // 1. Scroll-Scrubbed Horizontal Velocity Marquee Band
      if (marqueeTrackRef.current) {
        gsap.fromTo(
          marqueeTrackRef.current,
          { xPercent: 0 },
          {
            xPercent: -22,
            ease: "none",
            scrollTrigger: {
              trigger: marqueeTrackRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.9,
            },
          },
        );
      }

      // 2. GSAP ScrollTrigger Staggered 3D Perspective Reveal on 4 Pillars
      if (pillarsGridRef.current) {
        const cards = pillarsGridRef.current.querySelectorAll(".ks-lp-pillar-card");
        gsap.fromTo(
          cards,
          { opacity: 0, y: 42, rotateX: 12, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            rotateX: 0,
            scale: 1,
            duration: 0.7,
            stagger: 0.1,
            ease: "power3.out",
            scrollTrigger: {
              trigger: pillarsGridRef.current,
              start: "top 82%",
              once: true,
            },
          },
        );
      }

      // 3. Scroll-Scrubbed SVG Path Drawing + Card Tilt Settle on 4-Step Workflow
      if (workflowSectionRef.current) {
        const path = workflowLineRef.current;
        if (path) {
          const length = path.getTotalLength();
          gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
          gsap.to(path, {
            strokeDashoffset: 0,
            ease: "none",
            scrollTrigger: {
              trigger: workflowSectionRef.current,
              start: "top 75%",
              end: "bottom 65%",
              scrub: 0.8,
            },
          });
        }

        const stepCards = workflowSectionRef.current.querySelectorAll(".ks-lp-workflow-card");
        gsap.fromTo(
          stepCards,
          { opacity: 0, y: 36, rotation: (i) => (i % 2 === 0 ? -2.5 : 2.5) },
          {
            opacity: 1,
            y: 0,
            rotation: 0,
            duration: 0.65,
            stagger: 0.12,
            ease: "back.out(1.4)",
            scrollTrigger: {
              trigger: workflowSectionRef.current,
              start: "top 78%",
              once: true,
            },
          },
        );
      }
    });

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <div ref={rootRef}>
      {/* Kinetic Scroll-Scrubbed Pastel Marquee Divider */}
      <div className="ks-marquee-band" aria-hidden="true">
        <div ref={marqueeTrackRef} className="ks-marquee-track">
          <span>APPEND-ONLY LEDGER</span>
          <span className="ks-marquee-star">★</span>
          <span>NESTED BOM 5 LEVEL</span>
          <span className="ks-marquee-star">★</span>
          <span>ZERO-FLOAT WMA</span>
          <span className="ks-marquee-star">★</span>
          <span>POSTGRESQL 17 RLS</span>
          <span className="ks-marquee-star">★</span>
          <span>OLDEST-FIRST SETTLEMENT</span>
          <span className="ks-marquee-star">★</span>
          <span>WCAG 2.2 AA</span>
          <span className="ks-marquee-star">★</span>
          <span>APPEND-ONLY LEDGER</span>
          <span className="ks-marquee-star">★</span>
          <span>NESTED BOM 5 LEVEL</span>
        </div>
      </div>

      <div className="ks-lp-below">
        {/* 1. Spacious Feature Pillars Section (GSAP 3D Stagger) */}
        <section id="fitur" className="ks-lp-band" aria-label="Fitur utama KalaStock">
          <div className="ks-lp-band-head">
            <div>
              <span
                className="ks-badge"
                style={{
                  backgroundColor: "var(--ks-primary-soft)",
                  color: "var(--ks-primary-strong)",
                  marginBottom: "10px",
                }}
              >
                Arsitektur Ledger F&amp;B
              </span>
              <h2 className="ks-lp-band-title">Empat Pilar Kontrol Biaya &amp; Persediaan</h2>
              <p className="ks-lp-band-sub">
                Dirancang dari nol untuk realitas operasional kafe &amp; restoran — bukan
                spreadsheet yang dipaksa jadi ERP.
              </p>
            </div>
            <Link href="/dashboard" className="ks-btn ks-btn-secondary">
              Buka Dashboard →
            </Link>
          </div>

          <div ref={pillarsGridRef} className="ks-grid-kpi" style={{ perspective: "1200px" }}>
            {PILLARS.map((pillar) => (
              <motion.article
                key={pillar.title}
                whileHover={{ y: -6, transition: { type: "spring", stiffness: 360, damping: 22 } }}
                className="ks-kpi-tile ks-lp-pillar-card"
                data-variant={pillar.variant}
              >
                <span className="ks-kpi-label">{pillar.label}</span>
                <span className="ks-kpi-value" style={{ fontSize: "20px" }}>
                  {pillar.title}
                </span>
                <span className="ks-kpi-meta">{pillar.desc}</span>
              </motion.article>
            ))}
          </div>
        </section>

        {/* 2. Spacious 4-Step Workflow with Scroll-Scrubbed SVG Connector */}
        <section
          id="alur"
          ref={workflowSectionRef}
          className="ks-lp-band"
          aria-label="Alur kerja KalaStock"
        >
          <div className="ks-lp-band-head">
            <div>
              <span
                className="ks-badge"
                style={{
                  backgroundColor: "var(--ks-secondary-soft)",
                  color: "var(--ks-secondary-foreground)",
                  marginBottom: "10px",
                }}
              >
                Alur Kerja Harian
              </span>
              <h2 className="ks-lp-band-title">Dari Bahan Baku Hingga Laporan Margin Harian</h2>
            </div>
          </div>

          <div className="ks-workflow-wrap">
            {/* Scroll-scrubbed SVG connecting line across all 4 steps on desktop */}
            <svg
              className="ks-workflow-svg-line"
              viewBox="0 0 1100 32"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M 40 16 C 220 2, 340 30, 550 16 C 760 2, 880 30, 1060 16"
                stroke="#E5E5E5"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                ref={workflowLineRef}
                d="M 40 16 C 220 2, 340 30, 550 16 C 760 2, 880 30, 1060 16"
                stroke="#3F6212"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>

            <div className="ks-lp-workflow-grid">
              {WORKFLOW_STEPS.map((item) => (
                <motion.article
                  key={item.step}
                  whileHover={{ y: -5, transition: { type: "spring", stiffness: 360, damping: 24 } }}
                  className="ks-lp-workflow-card"
                  style={{ backgroundColor: item.bg }}
                >
                  <span
                    className="ks-tabular"
                    style={{ fontSize: "12px", fontWeight: 800, color: item.accent }}
                  >
                    LANGKAH {item.step}
                  </span>
                  <h3 style={{ margin: 0, fontSize: "17px", color: designTokens.colors.text }}>
                    {item.title}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "13px",
                      color: designTokens.colors.textSecondary,
                      lineHeight: 1.55,
                    }}
                  >
                    {item.desc}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Closing Pastel CTA */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45 }}
          className="ks-lp-cta-banner"
        >
          <div style={{ maxWidth: "600px" }}>
            <h2
              style={{
                margin: 0,
                fontSize: "26px",
                color: "var(--ks-primary-foreground)",
                letterSpacing: "-0.02em",
              }}
            >
              Siap rapikan stok dan margin kedai Anda hari ini?
            </h2>
            <p style={{ margin: "8px 0 0", fontSize: "14px", color: "var(--ks-text-secondary)" }}>
              Mulai dari akun demo lokal Kopi Kala Kemang atau buat organisasi &amp; outlet baru
              dalam hitungan menit.
            </p>
          </div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link
              href="/login"
              className="ks-auth-submit"
              style={{ width: "auto", backgroundColor: "#172019", color: "#FFFFFF" }}
            >
              Daftar &amp; Setup Outlet →
            </Link>
            <Link href="/dashboard" className="ks-auth-secondary-btn" style={{ width: "auto" }}>
              Buka Workspace
            </Link>
          </div>
        </motion.section>

        {/* 4. Clean Footer */}
        <footer className="ks-lp-footer">
          <span>© 2026 KalaStock — Smart Inventory &amp; Recipe Costing for F&amp;B</span>
          <span>WCAG 2.2 AA · Multi-Tenant PostgreSQL 17 RLS · Zero-Float Decimal Ledger</span>
        </footer>
      </div>
    </div>
  );
}
