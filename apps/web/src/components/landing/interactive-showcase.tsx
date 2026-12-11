"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  computeSimulatedMenuMetrics,
  CSV_PREVIEW_ROWS,
  formatIdrInteger,
  SHOWCASE_MENU_PRESETS,
  STOCK_ALERT_CARDS,
  type ShowcaseMenuPreset,
  type ShowcaseTabId,
} from "./showcase-data";

gsap.registerPlugin(ScrollTrigger);

const SHOWCASE_TABS: readonly { readonly id: ShowcaseTabId; readonly label: string }[] = [
  { id: "resep", label: "Simulasi Resep & HPP" },
  { id: "csv", label: "Import CSV Kasir" },
  { id: "stok", label: "Alert Stok & Opname" },
];

export function InteractiveShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const introRef = useRef<HTMLDivElement | null>(null);
  const titleLine1Ref = useRef<HTMLSpanElement | null>(null);
  const titleLine2Ref = useRef<HTMLSpanElement | null>(null);
  const watermarkTopRef = useRef<HTMLDivElement | null>(null);
  const watermarkBotRef = useRef<HTMLDivElement | null>(null);
  const orbitTLRef = useRef<HTMLDivElement | null>(null);
  const orbitBLRef = useRef<HTMLDivElement | null>(null);
  const orbitTRRef = useRef<HTMLDivElement | null>(null);
  const orbitBRRef = useRef<HTMLDivElement | null>(null);
  const windowRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("resep");
  const [selectedMenuId, setSelectedMenuId] =
    useState<ShowcaseMenuPreset["id"]>("matcha-latte");
  const [deltaPercent, setDeltaPercent] = useState<number>(10);
  const [scrollPhase, setScrollPhase] = useState<0 | 1 | 2>(0);

  const activePreset =
    SHOWCASE_MENU_PRESETS.find((m) => m.id === selectedMenuId) ?? SHOWCASE_MENU_PRESETS[0]!;
  const metrics = computeSimulatedMenuMetrics(activePreset, deltaPercent);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const intro = introRef.current;
    const appWindow = windowRef.current;
    const progressBar = progressBarRef.current;
    if (!section || !stage || !intro || !appWindow) return;

    const mm = gsap.matchMedia();

    mm.add("(min-width: 960px) and (prefers-reduced-motion: no-preference)", () => {
      // Smooth cursor parallax on orbital cards using gsap.quickTo (Noodle Studio signature)
      const orbitals = [
        { el: orbitTLRef.current, depth: 18 },
        { el: orbitBLRef.current, depth: -14 },
        { el: orbitTRRef.current, depth: -18 },
        { el: orbitBRRef.current, depth: 15 },
      ].filter((o): o is { el: HTMLDivElement; depth: number } => o.el !== null);

      const quickMovers = orbitals.map(({ el, depth }) => ({
        xTo: gsap.quickTo(el, "xPercent", { duration: 0.65, ease: "power3.out" }),
        yTo: gsap.quickTo(el, "yPercent", { duration: 0.65, ease: "power3.out" }),
        depth,
      }));

      const handlePointerMove = (e: PointerEvent) => {
        const rect = section.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        for (const m of quickMovers) {
          m.xTo(nx * m.depth);
          m.yTo(ny * m.depth);
        }
      };

      section.addEventListener("pointermove", handlePointerMove);

      // Initial 3D folded state for the Interactive App Showcase Window
      gsap.set(appWindow, {
        autoAlpha: 0,
        y: 96,
        scale: 0.88,
        rotateX: 12,
        clipPath: "inset(12% 8% 12% 8% round 28px)",
        transformPerspective: 1400,
        pointerEvents: "none",
      });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "+=195%",
          pin: true,
          scrub: 1.15,
          anticipatePin: 1,
          onUpdate: (self) => {
            if (progressBar) {
              progressBar.style.transform = `scaleX(${self.progress})`;
            }
            const nextPhase: 0 | 1 | 2 =
              self.progress < 0.25 ? 0 : self.progress < 0.56 ? 1 : 2;
            setScrollPhase((prev) => (prev === nextPhase ? prev : nextPhase));
            appWindow.style.pointerEvents = self.progress >= 0.44 ? "auto" : "none";
          },
        },
      });

      // 1. Background kinetic watermark parallax across full scroll duration
      if (watermarkTopRef.current) {
        tl.to(watermarkTopRef.current, { xPercent: -14, ease: "none", duration: 1 }, 0);
      }
      if (watermarkBotRef.current) {
        tl.to(watermarkBotRef.current, { xPercent: 14, ease: "none", duration: 1 }, 0);
      }

      // 2. Orbital preview cards fly radially outward like studio doors (3D scatter)
      if (orbitTLRef.current) {
        tl.to(
          orbitTLRef.current,
          { x: -240, y: -110, rotation: -14, scale: 0.8, autoAlpha: 0, duration: 0.42, ease: "power2.inOut" },
          0.04,
        );
      }
      if (orbitBLRef.current) {
        tl.to(
          orbitBLRef.current,
          { x: -250, y: 120, rotation: 12, scale: 0.8, autoAlpha: 0, duration: 0.42, ease: "power2.inOut" },
          0.06,
        );
      }
      if (orbitTRRef.current) {
        tl.to(
          orbitTRRef.current,
          { x: 240, y: -110, rotation: 14, scale: 0.8, autoAlpha: 0, duration: 0.42, ease: "power2.inOut" },
          0.05,
        );
      }
      if (orbitBRRef.current) {
        tl.to(
          orbitBRRef.current,
          { x: 250, y: 120, rotation: -12, scale: 0.8, autoAlpha: 0, duration: 0.42, ease: "power2.inOut" },
          0.07,
        );
      }

      // 3. Split-line headline parting + intro lift-out
      if (titleLine1Ref.current) {
        tl.to(titleLine1Ref.current, { x: -46, duration: 0.36, ease: "power2.inOut" }, 0.08);
      }
      if (titleLine2Ref.current) {
        tl.to(titleLine2Ref.current, { x: 46, duration: 0.36, ease: "power2.inOut" }, 0.08);
      }
      tl.to(
        intro,
        { autoAlpha: 0, y: -44, scale: 0.94, duration: 0.36, ease: "power2.inOut" },
        0.1,
      );

      // 4. Interactive App Showcase 3D Perspective Unfold + Clip-Path Iris Reveal
      tl.to(
        appWindow,
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          rotateX: 0,
          clipPath: "inset(0% 0% 0% 0% round 22px)",
          duration: 0.44,
          ease: "power3.out",
        },
        0.24,
      );

      // 5. Hold pinned cleanly so user can play with menu cards, slider, and tabs
      tl.to(appWindow, { duration: 0.34 }, 0.68);

      return () => {
        section.removeEventListener("pointermove", handlePointerMove);
      };
    });

    // Mobile (<960px): smooth horizontal side-slide reveal on scroll (no pinned lock)
    mm.add("(max-width: 959px) and (prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        intro,
        { opacity: 0, x: -36 },
        {
          opacity: 1,
          x: 0,
          duration: 0.65,
          ease: "power3.out",
          scrollTrigger: {
            trigger: intro,
            start: "top 88%",
            once: true,
          },
        },
      );

      gsap.fromTo(
        appWindow,
        { opacity: 0, x: 52, rotation: 1 },
        {
          opacity: 1,
          x: 0,
          rotation: 0,
          duration: 0.72,
          ease: "power3.out",
          scrollTrigger: {
            trigger: appWindow,
            start: "top 88%",
            once: true,
          },
        },
      );
    });

    return () => {
      mm.revert();
    };
  }, []);

  function scrollToPhase(targetProgress: number) {
    if (typeof window !== "undefined" && window.innerWidth >= 960 && sectionRef.current) {
      const st = ScrollTrigger.getAll().find((t) => t.trigger === sectionRef.current);
      if (st) {
        const targetY = st.start + (st.end - st.start) * targetProgress;
        window.scrollTo({ top: targetY, behavior: "smooth" });
        return;
      }
      const rect = sectionRef.current.getBoundingClientRect();
      window.scrollTo({
        top: window.scrollY + rect.top + window.innerHeight * targetProgress * 1.4,
        behavior: "smooth",
      });
    } else if (windowRef.current) {
      windowRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <section
      id="hpp"
      ref={sectionRef}
      className="ks-story-section"
      aria-label="Eksplorasi Interaktif KalaStock"
    >
      {/* Top Scroll Progress Bar */}
      <div className="ks-story-progress-track" aria-hidden="true">
        <div ref={progressBarRef} className="ks-story-progress-fill" />
      </div>

      {/* Kinetic Background Watermark Typography (Scrubbed Horizontal Parallax) */}
      <div className="ks-story-watermarks" aria-hidden="true">
        <div ref={watermarkTopRef} className="ks-story-wm-line">
          APPEND-ONLY LEDGER · NESTED BOM · WEIGHTED MOVING AVERAGE · REAL-TIME HPP ·
        </div>
        <div ref={watermarkBotRef} className="ks-story-wm-line ks-story-wm-line-2">
          COST SIMULATOR · POS CSV FINGERPRINT · NEGATIVE STOCK SETTLEMENT · POSTGRESQL RLS ·
        </div>
      </div>

      <div ref={stageRef} className="ks-story-viewport">
        {/* =================================================================
            4 ORBITAL FULL-BLEED VISUAL CARDS (Fill Left & Right Canvas!)
           ================================================================= */}
        <div className="ks-story-orbitals" aria-hidden="true">
          {/* Top-Left: Supplier Price Spike Card */}
          <div ref={orbitTLRef} className="ks-orbit-card ks-orbit-tl">
            <div className="ks-orbit-card-head">
              <span className="ks-orbit-pill" data-variant="peach">
                Nota Supplier
              </span>
              <span className="ks-orbit-delta ks-tabular">+20%</span>
            </div>
            <div className="ks-orbit-title">Susu UHT Full Cream</div>
            <div className="ks-orbit-sub ks-tabular">Rp18.000 → Rp21.600 / L</div>
            <div className="ks-orbit-spark">
              <svg viewBox="0 0 140 28" width="100%" height="26" fill="none">
                <path
                  d="M2 22 L28 20 L54 21 L82 14 L110 10 L138 4"
                  stroke="#172019"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="138" cy="4" r="3.5" fill="#DAF39F" stroke="#172019" strokeWidth="1.6" />
              </svg>
            </div>
          </div>

          {/* Bottom-Left: Nested BOM Tree Card */}
          <div ref={orbitBLRef} className="ks-orbit-card ks-orbit-bl ks-orbit-dark">
            <span className="ks-orbit-pill" data-variant="lavender">
              Nested BOM v1
            </span>
            <div className="ks-orbit-title" style={{ color: "#FFFFFF", marginTop: "8px" }}>
              Es Kopi Susu Gula Aren
            </div>
            <div className="ks-orbit-tree ks-tabular">
              <span>├─ 18 g House Blend</span>
              <span>├─ 150 ml Fresh Milk</span>
              <span>└─ 20 ml Sirup Aren (Batch)</span>
            </div>
          </div>

          {/* Top-Right: POS CSV Auto-Post Card */}
          <div ref={orbitTRRef} className="ks-orbit-card ks-orbit-tr">
            <div className="ks-orbit-card-head">
              <span className="ks-orbit-pill" data-variant="sky">
                Import CSV POS
              </span>
              <span className="ks-orbit-check">✓</span>
            </div>
            <div className="ks-orbit-title">75 Struk Terposting</div>
            <div className="ks-orbit-sub ks-tabular">0 Duplikat · 0 Selisih Mapping</div>
            <div className="ks-orbit-mini-bars">
              <span style={{ width: "86%", backgroundColor: "var(--ks-primary)" }} />
              <span style={{ width: "64%", backgroundColor: "var(--ks-secondary)" }} />
              <span style={{ width: "48%", backgroundColor: "var(--ks-tertiary)" }} />
            </div>
          </div>

          {/* Bottom-Right: Live Margin Shift Card + Perched Bird */}
          <div ref={orbitBRRef} className="ks-orbit-card ks-orbit-br">
            <Image
              src="/burung.png"
              alt=""
              width={74}
              height={74}
              className="ks-orbit-bird"
            />
            <span className="ks-orbit-pill" data-variant="lime">
              Dampak Margin Instan
            </span>
            <div className="ks-orbit-margin-row ks-tabular">
              <strong>64,5%</strong>
              <span>→</span>
              <strong style={{ color: "var(--ks-primary-strong)" }}>62,1%</strong>
            </div>
            <div className="ks-orbit-bar">
              <span style={{ width: "38%", backgroundColor: "var(--ks-tertiary)" }} />
              <span style={{ width: "62%", backgroundColor: "var(--ks-primary)" }} />
            </div>
            <div className="ks-orbit-sub">Read-only · 0 mutasi stok</div>
          </div>
        </div>

        {/* =================================================================
            PHASE 1: Center Editorial Intro (Parting Headline + Trigger CTA)
           ================================================================= */}
        <div ref={introRef} className="ks-story-intro">
          <span className="ks-story-eyebrow">
            Interactive Sandbox · Read-Only Ledger
          </span>

          <h2 className="ks-story-title">
            <span ref={titleLine1Ref} className="ks-story-title-line">
              Satu perubahan harga bahan,
            </span>
            <span ref={titleLine2Ref} className="ks-story-title-line ks-story-title-accent">
              langsung terlihat ke margin Anda.
            </span>
          </h2>

          <p className="ks-story-lead">
            Tidak perlu tebak-tebakan di Excel. Uji langsung bagaimana KalaStock menghitung HPP
            bertingkat (Nested BOM), memproses CSV kasir, dan melacak stok negatif secara real-time.
          </p>

          <div className="ks-story-actions">
            <button
              type="button"
              className="ks-story-trigger-btn"
              onClick={() => scrollToPhase(0.72)}
            >
              <span>Buka Interactive App Showcase</span>
              <span aria-hidden="true">↓</span>
            </button>
            <span className="ks-story-scroll-hint">
              Scroll perlahan untuk membuka ruang simulasi di tempat yang sama
            </span>
          </div>
        </div>

        {/* =================================================================
            PHASE 2: Jembatan Visual — Interactive App Showcase Window
           ================================================================= */}
        <div ref={windowRef} id="app-showcase" className="ks-showcase-wrap">
          <div className="ks-showcase-window">
            {/* Top Window Bar & Framer Motion Tab Switcher */}
            <div className="ks-showcase-topbar">
              <div className="ks-showcase-window-meta">
                <div className="ks-showcase-dots" aria-hidden="true">
                  <span style={{ backgroundColor: "#FFDEB1" }} />
                  <span style={{ backgroundColor: "#EBD4FF" }} />
                  <span style={{ backgroundColor: "#DAF39F" }} />
                </div>
                <span className="ks-showcase-divider" aria-hidden="true" />
                <span className="ks-showcase-outlet-pill">
                  <span className="ks-showcase-live-dot" aria-hidden="true" />
                  outlet: kopi-kala-kemang
                </span>
              </div>

              <div className="ks-showcase-tabs" role="tablist" aria-label="Pilih simulasi KalaStock">
                {SHOWCASE_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className="ks-showcase-tab"
                      data-active={isActive ? "true" : "false"}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="ksShowcaseTabPill"
                          className="ks-showcase-tab-bg"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        />
                      ) : null}
                      <span className="ks-showcase-tab-label">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Tab Panels */}
            <div className="ks-showcase-body">
              <AnimatePresence mode="wait">
                {activeTab === "resep" ? (
                  <motion.div
                    key="panel-resep"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.24 }}
                    className="ks-showcase-grid-resep"
                  >
                    <div className="ks-showcase-resep-left">
                      <div>
                        <span className="ks-showcase-tag" data-variant="lavender">
                          COST SIMULATOR · READ-ONLY
                        </span>
                        <h3 className="ks-showcase-heading">
                          Geser Harga Bahan, Lihat Dampak Margin Seketika
                        </h3>
                        <p className="ks-showcase-desc">
                          Pilih menu dan simulasikan perubahan harga bahan utama tanpa mengubah
                          stok aktual gudang Anda.
                        </p>
                      </div>

                      <div>
                        <span className="ks-showcase-step-label">1. Pilih Menu Kedai:</span>
                        <div className="ks-showcase-menu-grid">
                          {SHOWCASE_MENU_PRESETS.map((menu) => {
                            const selected = menu.id === activePreset.id;
                            return (
                              <button
                                key={menu.id}
                                type="button"
                                className="ks-showcase-menu-card"
                                data-selected={selected ? "true" : "false"}
                                onClick={() => setSelectedMenuId(menu.id)}
                              >
                                <span className="ks-showcase-menu-name">{menu.name}</span>
                                <span className="ks-showcase-menu-price ks-tabular">
                                  Jual: {formatIdrInteger(menu.sellingPriceIdr)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="ks-showcase-slider-box">
                        <div className="ks-showcase-slider-head">
                          <label
                            htmlFor="ks-showcase-slider"
                            className="ks-showcase-step-label"
                            style={{ margin: 0 }}
                          >
                            2. Simulasi {activePreset.sliderIngredientName}
                          </label>
                          <span className="ks-showcase-price-badge ks-tabular">
                            {formatIdrInteger(metrics.simulatedUnitPriceIdr)} /{" "}
                            {activePreset.sliderUnitLabel} (
                            {deltaPercent > 0 ? `+${deltaPercent}%` : `${deltaPercent}%`})
                          </span>
                        </div>
                        <input
                          id="ks-showcase-slider"
                          type="range"
                          min={-20}
                          max={40}
                          step={5}
                          value={deltaPercent}
                          onChange={(e) => setDeltaPercent(Number(e.target.value))}
                          className="ks-showcase-range"
                        />
                        <div className="ks-showcase-slider-scale ks-tabular">
                          <span>−20% (Promo Supplier)</span>
                          <span>Harga Awal</span>
                          <span>+40% (Kenaikan Pasar)</span>
                        </div>
                      </div>

                      <div>
                        <span className="ks-showcase-step-label">
                          Potongan Stok Otomatis per 1 Porsi Terjual:
                        </span>
                        <div className="ks-showcase-deduction-row">
                          {activePreset.deductions.map((chip) => (
                            <span
                              key={chip.label}
                              className="ks-showcase-deduction-chip ks-tabular"
                              data-variant={chip.variant}
                            >
                              {chip.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="ks-showcase-dark-panel">
                      <div className="ks-showcase-dark-head">
                        <div>
                          <span className="ks-showcase-dark-eyebrow">KALKULASI WMA AKTUAL</span>
                          <h4 className="ks-showcase-dark-title">{activePreset.name}</h4>
                        </div>
                        <span
                          className="ks-showcase-health-badge"
                          data-healthy={metrics.isHealthyMargin ? "true" : "false"}
                        >
                          {metrics.isHealthyMargin ? "Margin Sehat" : "Margin Tertekan"}
                        </span>
                      </div>

                      <div className="ks-showcase-dark-metrics">
                        <div className="ks-showcase-dark-box">
                          <span className="ks-showcase-dark-label">HPP / Porsi</span>
                          <span
                            className="ks-showcase-dark-value ks-tabular"
                            style={{ color: "var(--ks-primary)" }}
                          >
                            {formatIdrInteger(metrics.hppIdr)}
                          </span>
                        </div>
                        <div className="ks-showcase-dark-box">
                          <span className="ks-showcase-dark-label">Harga Jual</span>
                          <span className="ks-showcase-dark-value ks-tabular">
                            {formatIdrInteger(activePreset.sellingPriceIdr)}
                          </span>
                        </div>
                      </div>

                      <div
                        className="ks-showcase-dark-box"
                        style={{ display: "flex", flexDirection: "column", gap: "10px" }}
                      >
                        <div className="ks-showcase-bar-labels ks-tabular">
                          <span>
                            Food Cost:{" "}
                            <strong style={{ color: "#FFFFFF" }}>
                              {metrics.foodCostPct.toFixed(1).replace(".", ",")}%
                            </strong>
                          </span>
                          <span style={{ color: "var(--ks-primary)" }}>
                            Gross Margin:{" "}
                            <strong>{metrics.grossMarginPct.toFixed(1).replace(".", ",")}%</strong>
                          </span>
                        </div>

                        <div
                          className="ks-showcase-split-bar"
                          role="img"
                          aria-label={`Food cost ${metrics.foodCostPct}% dan gross margin ${metrics.grossMarginPct}%`}
                        >
                          <motion.div
                            className="ks-showcase-bar-cost"
                            animate={{ width: `${Math.min(100, Math.max(8, metrics.foodCostPct))}%` }}
                            transition={{ type: "spring", stiffness: 260, damping: 28 }}
                          />
                          <motion.div
                            className="ks-showcase-bar-margin"
                            animate={{
                              width: `${Math.min(100, Math.max(8, metrics.grossMarginPct))}%`,
                            }}
                            transition={{ type: "spring", stiffness: 260, damping: 28 }}
                          />
                        </div>

                        <div className="ks-showcase-profit-line ks-tabular">
                          Laba kotor per porsi:{" "}
                          <strong style={{ color: "var(--ks-primary)" }}>
                            {formatIdrInteger(metrics.grossProfitIdr)}
                          </strong>
                        </div>
                      </div>

                      <Link href="/login?next=/reports" className="ks-showcase-dark-cta">
                        Masuk untuk Cost Simulator Lengkap →
                      </Link>
                    </div>
                  </motion.div>
                ) : null}

                {activeTab === "csv" ? (
                  <motion.div
                    key="panel-csv"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.24 }}
                    className="ks-showcase-grid-csv"
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      <span className="ks-showcase-tag" data-variant="sky">
                        REKAP PENJUALAN HARIAN
                      </span>
                      <h3 className="ks-showcase-heading">
                        Upload CSV Kasir, Stok Beres dalam 5 Detik
                      </h3>
                      <p className="ks-showcase-desc">
                        Ekspor laporan penjualan dari POS Anda. KalaStock melakukan fingerprinting
                        per struk, deduplikasi otomatis, dan memotong bahan hingga gramasi terkecil.
                      </p>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", paddingTop: "4px" }}>
                        <span className="ks-showcase-deduction-chip" data-variant="lime">
                          75 Struk Terposting
                        </span>
                        <span className="ks-showcase-deduction-chip" data-variant="sky">
                          0 Selisih Mapping
                        </span>
                      </div>
                    </div>

                    <div className="ks-showcase-csv-table">
                      <div className="ks-showcase-csv-head">
                        <span>File: penjualan_kemang_10des.csv</span>
                        <span className="ks-showcase-csv-valid">Valid &amp; Siap Posting</span>
                      </div>
                      <div className="ks-showcase-csv-rows">
                        {CSV_PREVIEW_ROWS.map((row) => (
                          <div key={row.menu} className="ks-showcase-csv-row">
                            <div>
                              <p className="ks-showcase-csv-menu">
                                {row.menu} <span>{row.qty}</span>
                              </p>
                              <p className="ks-showcase-csv-deduction ks-tabular">{row.deduction}</p>
                            </div>
                            <span
                              className="ks-showcase-deduction-chip ks-tabular"
                              data-variant={row.variant}
                            >
                              {row.hpp}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ) : null}

                {activeTab === "stok" ? (
                  <motion.div
                    key="panel-stok"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.24 }}
                    className="ks-showcase-grid-stok"
                  >
                    {STOCK_ALERT_CARDS.map((card) => (
                      <div
                        key={card.title}
                        className="ks-showcase-stok-card"
                        data-variant={card.variant}
                      >
                        <div>
                          <div className="ks-showcase-stok-head">
                            <span className="ks-showcase-stok-badge">{card.badge}</span>
                            <span className="ks-showcase-stok-meta ks-tabular">{card.meta}</span>
                          </div>
                          <h4 className="ks-showcase-stok-title">{card.title}</h4>
                          <p className="ks-showcase-stok-desc">{card.desc}</p>
                        </div>

                        <div className="ks-showcase-stok-footer ks-tabular">
                          <span>{card.qtyLabel}</span>
                          <strong data-tone={card.qtyTone}>{card.qtyValue}</strong>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Phase Dock (Clickable Jump Pills) */}
      <div className="ks-story-dock" aria-label="Tahap eksplorasi interaktif">
        <button
          type="button"
          className="ks-story-dock-pill"
          data-active={scrollPhase === 0 ? "true" : "false"}
          onClick={() => scrollToPhase(0.02)}
        >
          01 Konteks
        </button>
        <button
          type="button"
          className="ks-story-dock-pill"
          data-active={scrollPhase === 1 ? "true" : "false"}
          onClick={() => scrollToPhase(0.45)}
        >
          02 Transisi
        </button>
        <button
          type="button"
          className="ks-story-dock-pill"
          data-active={scrollPhase === 2 ? "true" : "false"}
          onClick={() => scrollToPhase(0.76)}
        >
          03 Interactive Showcase
        </button>
      </div>
    </section>
  );
}
