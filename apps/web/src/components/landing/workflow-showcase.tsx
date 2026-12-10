"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function WorkflowShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    // Desktop (>=960px): Cards enter smoothly from bottom + vertical inner mockup parallax
    mm.add("(min-width: 960px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = root.querySelectorAll<HTMLElement>(".ks-wf-card");

      cards.forEach((card) => {
        gsap.fromTo(
          card,
          { opacity: 0, y: 42, scale: 0.985 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.72,
            ease: "power3.out",
            scrollTrigger: {
              trigger: card,
              start: "top 84%",
              once: true,
            },
          },
        );

        const mockup = card.querySelector<HTMLElement>(".ks-wf-mockup");
        if (mockup) {
          gsap.fromTo(
            mockup,
            { y: 26 },
            {
              y: -8,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.85,
              },
            },
          );
        }
      });
    });

    // Mobile (<960px): Cards glide in alternating from left & right screen edges
    mm.add("(max-width: 959px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = root.querySelectorAll<HTMLElement>(".ks-wf-card");

      cards.forEach((card, idx) => {
        const fromLeft = idx % 2 === 0;
        gsap.fromTo(
          card,
          {
            opacity: 0,
            x: fromLeft ? -56 : 56,
            rotation: fromLeft ? -1.2 : 1.2,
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

        const mockup = card.querySelector<HTMLElement>(".ks-wf-mockup");
        if (mockup) {
          gsap.fromTo(
            mockup,
            { opacity: 0, x: fromLeft ? 28 : -28 },
            {
              opacity: 1,
              x: 0,
              duration: 0.6,
              delay: 0.12,
              ease: "power2.out",
              scrollTrigger: {
                trigger: card,
                start: "top 86%",
                once: true,
              },
            },
          );
        }
      });
    });

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <section
      id="alur"
      ref={sectionRef}
      className="ks-wf-section"
      aria-label="Alur kerja harian KalaStock"
    >
      <header className="ks-wf-header">
        <span className="ks-arch-eyebrow">ALUR KERJA HARIAN</span>
        <h2 className="ks-wf-headline">Dari Bahan Baku Hingga Laporan Margin Harian</h2>
        <p className="ks-wf-subtitle">
          Empat langkah operasional yang saling terhubung dalam satu ledger presisi desimal.
        </p>
      </header>

      <div className="ks-wf-stack">
        {/* STEP 01: Setup Katalog & Resep (Pastel Lime Backdrop — 2-Pane BOM Workspace Preview) */}
        <article className="ks-wf-card">
          <div className="ks-wf-left">
            <div className="ks-wf-left-top">
              <span className="ks-wf-step-pill" data-tone="lime">
                <span className="ks-wf-step-dot" />
                LANGKAH 01
              </span>
              <h3 className="ks-wf-card-title">Setup Katalog &amp; Resep Bertingkat</h3>
              <ul className="ks-wf-checklist">
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Konversi kemasan otomatis dari karton, botol, atau pack langsung ke gram &amp; ml.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Susun resep Nested BOM hingga 5 level lengkap dengan batas item STOCKED.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Versioning resep historis agar HPP transaksi lama tidak pernah berubah.
                  </span>
                </li>
              </ul>
            </div>
            <div className="ks-wf-actions">
              <Link href="/recipes" className="ks-wf-cta">
                Lihat Resep
              </Link>
            </div>
          </div>

          <div className="ks-wf-right ks-wf-bg-lime" aria-hidden="true">
            <div className="ks-wf-mockup">
              <div className="ks-wf-mock-head">
                <span className="ks-wf-mock-title">Es Kopi Susu Gula Aren</span>
                <span className="ks-wf-mock-tag" data-tone="lime">Resep v1 · Aktif</span>
              </div>

              <div className="ks-wf-mock-split">
                <div className="ks-wf-mock-sidebar">
                  <div className="ks-wf-mock-search">Cari bahan…</div>
                  <div className="ks-wf-mock-item is-active">
                    <strong>Espresso Blend</strong>
                    <span>18 g · Rp3.960</span>
                  </div>
                  <div className="ks-wf-mock-item">
                    <strong>Fresh Milk UHT</strong>
                    <span>150 ml · Rp2.700</span>
                  </div>
                  <div className="ks-wf-mock-item">
                    <strong>Sirup Gula Aren</strong>
                    <span>20 ml · STOCKED</span>
                  </div>
                </div>

                <div className="ks-wf-mock-main">
                  <p className="ks-wf-mock-desc">
                    Komposisi per 1 porsi cup 14oz dengan konversi satuan beli otomatis ke base unit.
                  </p>
                  <div className="ks-wf-mock-subhead">Komponen &amp; Konversi</div>
                  <ul className="ks-wf-mock-checks">
                    <li><span>☑</span> 1 karton Susu = 12.000 ml</li>
                    <li><span>☑</span> Sirup Aren (Batch Dapur · Level 2)</li>
                    <li><span>☑</span> Packaging Cup + Lid + Sedotan</li>
                  </ul>
                  <div className="ks-wf-mock-tags">
                    <span data-tone="lavender">Nested BOM</span>
                    <span data-tone="lime">STOCKED</span>
                    <span data-tone="sky">HPP Rp7.800</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* STEP 02: Pembelian & Produksi (Pastel Lavender Backdrop — Purchase & Batch Ledger Preview) */}
        <article className="ks-wf-card">
          <div className="ks-wf-left">
            <div className="ks-wf-left-top">
              <span className="ks-wf-step-pill" data-tone="lavender">
                <span className="ks-wf-step-dot" />
                LANGKAH 02
              </span>
              <h3 className="ks-wf-card-title">Pembelian Supplier &amp; Batch Produksi</h3>
              <ul className="ks-wf-checklist">
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Penerimaan nota supplier memperbarui Weighted Moving Average (WMA) secara presisi.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Catat batch produksi dapur (sirup, saus, adonan) dengan output aktual &amp; residu nol-drift.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Setiap mutasi bersifat append-only dengan proteksi idempotency key.
                  </span>
                </li>
              </ul>
            </div>
            <div className="ks-wf-actions">
              <Link href="/purchasing" className="ks-wf-cta">
                Lihat Pembelian
              </Link>
            </div>
          </div>

          <div className="ks-wf-right ks-wf-bg-lavender" aria-hidden="true">
            <div className="ks-wf-mockup">
              <div className="ks-wf-mock-head">
                <span className="ks-wf-mock-title">Penerimaan &amp; Produksi Dapur</span>
                <span className="ks-wf-mock-tag" data-tone="lavender">WMA Otomatis</span>
              </div>

              <div className="ks-wf-mock-kpi-row">
                <div className="ks-wf-mock-kpi">
                  <span>Nota #PO-104</span>
                  <strong className="ks-tabular">+5.000 g</strong>
                  <em>WMA Rp200 → Rp220/g</em>
                </div>
                <div className="ks-wf-mock-kpi">
                  <span>Batch Sirup Aren</span>
                  <strong className="ks-tabular">2.400 ml</strong>
                  <em>Biaya aktual Rp32/ml</em>
                </div>
              </div>

              <div className="ks-wf-mock-table">
                <div className="ks-wf-mt-head">
                  <span>Dokumen</span>
                  <span>Qty</span>
                  <span>Nilai Buku</span>
                  <span>Status</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>PO-104 · Arabica</strong>
                  <span>+5 kg</span>
                  <span>Rp1.100.000</span>
                  <span className="ks-wf-val-good">POSTED</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>PO-105 · Susu UHT</strong>
                  <span>+24 L</span>
                  <span>Rp432.000</span>
                  <span className="ks-wf-val-good">POSTED</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>PRD-019 · Sirup</strong>
                  <span>+2.400 ml</span>
                  <span>Rp76.800</span>
                  <span className="ks-wf-val-good">RESIDU 0</span>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* STEP 03: POS CSV & Settlement (Pastel Peach Backdrop — CSV Queue & Deficit Settlement Preview) */}
        <article className="ks-wf-card">
          <div className="ks-wf-left">
            <div className="ks-wf-left-top">
              <span className="ks-wf-step-pill" data-tone="peach">
                <span className="ks-wf-step-dot" />
                LANGKAH 03
              </span>
              <h3 className="ks-wf-card-title">Import POS CSV &amp; Settlement Stok Negatif</h3>
              <ul className="ks-wf-checklist">
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Unggah ekspor CSV kasir harian untuk memotong stok bahan baku secara massal.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Penjualan tidak pernah diblokir meski nota pembelian supplier terlambat diinput.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Defisit tertua dilunasi otomatis (oldest-first) dengan penyesuaian HPP terpisah.
                  </span>
                </li>
              </ul>
            </div>
            <div className="ks-wf-actions">
              <Link href="/sales" className="ks-wf-cta">
                Lihat Penjualan
              </Link>
            </div>
          </div>

          <div className="ks-wf-right ks-wf-bg-peach" aria-hidden="true">
            <div className="ks-wf-mockup">
              <div className="ks-wf-mock-head">
                <span className="ks-wf-mock-title">Rekap POS &amp; Antrean Settlement</span>
                <span className="ks-wf-mock-tag" data-tone="peach">Oldest-First</span>
              </div>

              <div className="ks-wf-mock-table">
                <div className="ks-wf-mt-head">
                  <span>Order / Item</span>
                  <span>Potong Stok</span>
                  <span>HPP Asli</span>
                  <span>Status</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>Es Kopi Susu ×42</strong>
                  <span>−756 g · −6,3 L</span>
                  <span>Rp327.600</span>
                  <span className="ks-wf-val-good">FINAL</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>Iced Americano ×19</strong>
                  <span>−342 g Kopi</span>
                  <span>Rp84.740</span>
                  <span className="ks-wf-val-good">FINAL</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>Matcha Latte ×14</strong>
                  <span>−2,24 L Susu</span>
                  <span>Rp147.784</span>
                  <span className="ks-wf-val-warn">PROVISIONAL</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <strong>Defisit Susu #08</strong>
                  <span>−150 ml</span>
                  <span>Adj +Rp500</span>
                  <span className="ks-wf-val-good">SETTLED ✓</span>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* STEP 04: Opname, Simulator & Digest (Pastel Sky Backdrop — Bonsai Profitability Table Style!) */}
        <article className="ks-wf-card">
          <div className="ks-wf-left">
            <div className="ks-wf-left-top">
              <span className="ks-wf-step-pill" data-tone="sky">
                <span className="ks-wf-step-dot" />
                LANGKAH 04
              </span>
              <h3 className="ks-wf-card-title">Opname, Simulator HPP &amp; Laporan Margin</h3>
              <ul className="ks-wf-checklist">
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Stok opname dengan proteksi konflik versi dan perbandingan Original vs Adjusted COGS.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Simulasikan kenaikan harga bahan tanpa mengubah stok aktual atau ledger.
                  </span>
                </li>
                <li>
                  <span className="ks-wf-check" aria-hidden="true">✓</span>
                  <span>
                    Ekspor CSV aman formula (OWASP) serta digest harian in-app &amp; Telegram.
                  </span>
                </li>
              </ul>
            </div>
            <div className="ks-wf-actions">
              <Link href="/reports" className="ks-wf-cta">
                Lihat Laporan
              </Link>
            </div>
          </div>

          <div className="ks-wf-right ks-wf-bg-sky" aria-hidden="true">
            <div className="ks-wf-mockup">
              <div className="ks-wf-mock-head">
                <span className="ks-wf-mock-title">Profitabilitas &amp; Margin Menu</span>
                <span className="ks-wf-mock-tag" data-tone="sky">Original vs Adjusted</span>
              </div>

              <div className="ks-wf-mock-table">
                <div className="ks-wf-mt-head">
                  <span>HPP Aktual</span>
                  <span>Laba Kotor</span>
                  <span>Margin</span>
                  <span>Omzet</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <span>Rp327.600</span>
                  <span className="ks-wf-val-good">Rp596.400</span>
                  <span className="ks-wf-val-good">64,5%</span>
                  <span>Rp924.000</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <span>Rp147.784</span>
                  <span className="ks-wf-val-good">Rp244.216</span>
                  <span className="ks-wf-val-good">62,3%</span>
                  <span>Rp392.000</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <span>Rp84.740</span>
                  <span className="ks-wf-val-good">Rp257.260</span>
                  <span className="ks-wf-val-good">75,2%</span>
                  <span>Rp342.000</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <span>Rp154.800</span>
                  <span className="ks-wf-val-bad">−Rp18.200</span>
                  <span className="ks-wf-val-bad">Adj −4%</span>
                  <span>Rp220.000</span>
                </div>
                <div className="ks-wf-mt-row ks-tabular">
                  <span>Rp122.080</span>
                  <span className="ks-wf-val-good">Rp227.920</span>
                  <span className="ks-wf-val-good">65,1%</span>
                  <span>Rp350.000</span>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
