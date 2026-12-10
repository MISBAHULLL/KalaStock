"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { WorkflowShowcase } from "./workflow-showcase";

gsap.registerPlugin(ScrollTrigger);

export function LandingBelowFold() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const pillarsGridRef = useRef<HTMLDivElement | null>(null);
  const ctaBannerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    // Shared Marquee scroll velocity on all viewports (with motion enabled)
    mm.add("(prefers-reduced-motion: no-preference)", () => {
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
    });

    // Desktop (>=960px): Editorial pillar cards & CTA rise smoothly from the bottom
    mm.add("(min-width: 960px) and (prefers-reduced-motion: no-preference)", () => {
      if (pillarsGridRef.current) {
        const cards = pillarsGridRef.current.querySelectorAll(".ks-arch-card");
        gsap.fromTo(
          cards,
          { opacity: 0, y: 48, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.75,
            stagger: 0.11,
            ease: "power3.out",
            scrollTrigger: {
              trigger: pillarsGridRef.current,
              start: "top 82%",
              once: true,
            },
          },
        );
      }

      if (ctaBannerRef.current) {
        gsap.fromTo(
          ctaBannerRef.current,
          { opacity: 0, y: 30 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            ease: "power3.out",
            scrollTrigger: {
              trigger: ctaBannerRef.current,
              start: "top 85%",
              once: true,
            },
          },
        );
      }
    });

    // Mobile (<960px): Cards glide in alternating from left & right screen edges
    mm.add("(max-width: 959px) and (prefers-reduced-motion: no-preference)", () => {
      if (pillarsGridRef.current) {
        const cards = pillarsGridRef.current.querySelectorAll<HTMLElement>(".ks-arch-card");
        cards.forEach((card, idx) => {
          const fromLeft = idx % 2 === 0;
          gsap.fromTo(
            card,
            {
              opacity: 0,
              x: fromLeft ? -56 : 56,
              rotation: fromLeft ? -1.4 : 1.4,
            },
            {
              opacity: 1,
              x: 0,
              rotation: 0,
              duration: 0.68,
              ease: "power3.out",
              scrollTrigger: {
                trigger: card,
                start: "top 88%",
                once: true,
              },
            },
          );
        });
      }

      if (ctaBannerRef.current) {
        gsap.fromTo(
          ctaBannerRef.current,
          { opacity: 0, x: -48 },
          {
            opacity: 1,
            x: 0,
            duration: 0.65,
            ease: "power3.out",
            scrollTrigger: {
              trigger: ctaBannerRef.current,
              start: "top 88%",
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
        {/* 1. Editorial Arsitektur Ledger F&B — Dreamy Pastel Showcase Cards */}
        <section id="fitur" className="ks-arch-section" aria-label="Arsitektur Ledger F&B KalaStock">
          {/* Soft atmospheric cloud drifting behind right header (matching editorial reference) */}
          <Image
            src="/awan_3d.png"
            alt=""
            width={420}
            height={315}
            aria-hidden="true"
            className="ks-arch-bg-cloud ks-lp-float-slow"
          />

          <header className="ks-arch-header">
            <span className="ks-arch-eyebrow">ARSITEKTUR LEDGER F&amp;B</span>
            <h2 className="ks-arch-headline">
              Struktur Ledger yang Mengikuti
              <br />
              Ritme Dapur Anda
            </h2>
            <p className="ks-arch-subtitle">
              Dirancang dari nol untuk realitas operasional kafe &amp; restoran — bukan spreadsheet
              yang dipaksa jadi ERP.
            </p>
          </header>

          <div ref={pillarsGridRef} className="ks-arch-grid">
            {/* CARD 1: Append-Only WMA (Pastel Lavender — Overlapping Mini-Cards) */}
            <motion.article
              whileHover={{ y: -6, transition: { type: "spring", stiffness: 320, damping: 24 } }}
              className="ks-arch-card ks-arch-card-lavender"
            >
              <div className="ks-arch-card-copy">
                <h3 className="ks-arch-card-title">Append-Only WMA</h3>
                <p className="ks-arch-card-sub">
                  Valuasi 50 digit desimal tanpa drift float &amp; konsistensi ledger T40
                </p>
              </div>

              <div className="ks-arch-visual ks-arch-visual-spaces" aria-hidden="true">
                <div className="ks-arch-mini-sheet ks-arch-sheet-back">
                  <div className="ks-arch-mini-row-head">
                    <span className="ks-arch-dot-icon" style={{ backgroundColor: "var(--ks-primary)" }}>W</span>
                    <strong>Opening Balance</strong>
                  </div>
                  <div className="ks-arch-mini-caption ks-tabular">500 g · Rp200/g</div>
                  <div className="ks-arch-mini-line">Nilai: Rp100.000</div>
                </div>

                <div className="ks-arch-mini-sheet ks-arch-sheet-front">
                  <div className="ks-arch-mini-row-head">
                    <span className="ks-arch-dot-icon" style={{ backgroundColor: "var(--ks-secondary)" }}>+</span>
                    <strong>Purchase Masuk</strong>
                  </div>
                  <div className="ks-arch-mini-caption ks-tabular">+500 g @Rp240/g</div>
                  <div className="ks-arch-mini-pill ks-tabular">WMA Baru: Rp220/g</div>
                  <div className="ks-arch-mini-line">Ledger T40 · 100% Utuh</div>
                </div>
              </div>
            </motion.article>

            {/* CARD 2: Nested BOM 5 Level (Pastel Sky + Cloud Texture — Tilted Folder/Tag Cards) */}
            <motion.article
              whileHover={{ y: -6, transition: { type: "spring", stiffness: 320, damping: 24 } }}
              className="ks-arch-card ks-arch-card-sky"
            >
              <Image
                src="/awan_3d.png"
                alt=""
                width={380}
                height={285}
                aria-hidden="true"
                className="ks-arch-card-cloud-tex"
              />
              <div className="ks-arch-card-copy">
                <h3 className="ks-arch-card-title">Nested BOM</h3>
                <p className="ks-arch-card-sub">
                  Resep bertingkat hingga 5 level &amp; batas item STOCKED
                </p>
              </div>

              <div className="ks-arch-visual ks-arch-visual-tilted" aria-hidden="true">
                <div className="ks-arch-mini-sheet ks-arch-tilt-left">
                  <div className="ks-arch-tilt-head">Resep v1</div>
                  <ul className="ks-arch-mini-list">
                    <li>› Espresso (MTO)</li>
                    <li>› Fresh Milk</li>
                    <li>› Vanilla Syrup</li>
                    <li>› Cup 14oz</li>
                  </ul>
                </div>

                <div className="ks-arch-mini-sheet ks-arch-tilt-right">
                  <div className="ks-arch-tilt-head">Aturan</div>
                  <ul className="ks-arch-mini-tags">
                    <li># STOCKED</li>
                    <li># Read-Only</li>
                    <li># Waste 5%</li>
                  </ul>
                </div>
              </div>
            </motion.article>

            {/* CARD 3: Settlement Stok Negatif (Pastel Lime — Structured Table Preview) */}
            <motion.article
              whileHover={{ y: -6, transition: { type: "spring", stiffness: 320, damping: 24 } }}
              className="ks-arch-card ks-arch-card-lime"
            >
              <div className="ks-arch-card-copy">
                <h3 className="ks-arch-card-title">Settlement</h3>
                <p className="ks-arch-card-sub">
                  Defisit stok negatif lunas oldest-first tanpa timpa snapshot
                </p>
              </div>

              <div className="ks-arch-visual ks-arch-visual-table" aria-hidden="true">
                <div className="ks-arch-mini-table">
                  <div className="ks-arch-mt-head">
                    <span># Mutasi</span>
                    <span>Status</span>
                  </div>
                  <div className="ks-arch-mt-group">
                    <span className="ks-arch-mt-pill">Oldest-First</span>
                  </div>
                  <div className="ks-arch-mt-row ks-tabular">
                    <span>1 · Defisit Susu</span>
                    <span>−150 ml</span>
                  </div>
                  <div className="ks-arch-mt-row ks-tabular">
                    <span>2 · Purchase In</span>
                    <span>+1.000 ml</span>
                  </div>
                  <div className="ks-arch-mt-row ks-tabular">
                    <span>3 · Adj HPP</span>
                    <span>+Rp500</span>
                  </div>
                  <div className="ks-arch-mt-row ks-tabular">
                    <span>4 · Snapshot</span>
                    <span>Utuh ✓</span>
                  </div>
                </div>
              </div>
            </motion.article>

            {/* CARD 4: PostgreSQL RLS & RBAC (Pastel Peach — Permission Sheet Preview) */}
            <motion.article
              whileHover={{ y: -6, transition: { type: "spring", stiffness: 320, damping: 24 } }}
              className="ks-arch-card ks-arch-card-peach"
            >
              <div className="ks-arch-card-copy">
                <h3 className="ks-arch-card-title">RLS &amp; RBAC</h3>
                <p className="ks-arch-card-sub">
                  Isolasi multi-tenant PostgreSQL 17 &amp; redaksi biaya staff
                </p>
              </div>

              <div className="ks-arch-visual ks-arch-visual-table" aria-hidden="true">
                <div className="ks-arch-mini-table">
                  <div className="ks-arch-mt-head">
                    <span>Role Tim</span>
                    <span>Akses Biaya</span>
                  </div>
                  <div className="ks-arch-mt-group">
                    <span className="ks-arch-mt-pill" style={{ backgroundColor: "var(--ks-primary-soft)", color: "var(--ks-primary-strong)" }}>
                      NOBYPASSRLS
                    </span>
                  </div>
                  <div className="ks-arch-mt-row">
                    <span>Owner</span>
                    <span style={{ color: "var(--ks-success-text)", fontWeight: 700 }}>Full ✓</span>
                  </div>
                  <div className="ks-arch-mt-row">
                    <span>Manager</span>
                    <span style={{ color: "var(--ks-primary-strong)", fontWeight: 700 }}>Read HPP</span>
                  </div>
                  <div className="ks-arch-mt-row">
                    <span>Inventory</span>
                    <span style={{ color: "var(--ks-muted)" }}>Ter-redaksi</span>
                  </div>
                  <div className="ks-arch-mt-row">
                    <span>Sales Staff</span>
                    <span style={{ color: "var(--ks-muted)" }}>Ter-redaksi</span>
                  </div>
                </div>
              </div>
            </motion.article>
          </div>
        </section>

        {/* 2. Bonsai-Style Stacked 2-Column Workflow Showcase */}
        <WorkflowShowcase />

        {/* 3. Closing Pastel CTA */}
        <section ref={ctaBannerRef} className="ks-lp-cta-banner">
          <div style={{ maxWidth: "600px" }}>
            <h2 className="ks-lp-cta-title">
              Siap rapikan stok dan margin kedai Anda hari ini?
            </h2>
            <p className="ks-lp-cta-sub">
              Mulai dari akun demo lokal Kopi Kala Kemang atau buat organisasi &amp; outlet baru
              dalam hitungan menit.
            </p>
          </div>
          <div className="ks-lp-cta-actions">
            <Link
              href="/login"
              className="ks-auth-submit ks-lp-cta-btn-primary"
            >
              Daftar &amp; Setup Outlet →
            </Link>
            <Link href="/dashboard" className="ks-auth-secondary-btn ks-lp-cta-btn-secondary">
              Buka Workspace
            </Link>
          </div>
        </section>

        {/* 4. Clean Footer */}
        <footer className="ks-lp-footer">
          <span>© 2026 KalaStock — Smart Inventory &amp; Recipe Costing for F&amp;B</span>
          <span>WCAG 2.2 AA · Multi-Tenant PostgreSQL 17 RLS · Zero-Float Decimal Ledger</span>
        </footer>
      </div>
    </div>
  );
}
