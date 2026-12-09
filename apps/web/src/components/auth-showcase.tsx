"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

interface ShowcaseSlide {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly subtitle: string;
}

const SHOWCASE_SLIDES: readonly ShowcaseSlide[] = [
  {
    id: "pos-gramasi",
    label: "Slide 1: Selamat Datang di KalaStock",
    title: "Selamat Datang di KalaStock",
    subtitle:
      "Kendalikan stok bahan baku, gramasi resep, dan HPP otomatis dari setiap porsi yang terjual, dalam satu tempat.",
  },
  {
    id: "precision-bom",
    label: "Slide 2: Presisi Gramasi & Kunci HPP",
    title: "Presisi Gramasi & Kunci HPP",
    subtitle:
      "Susun resep bertingkat (BOM) hingga satuan gram dan mililiter, serta pantau perubahan harga modal secara real-time.",
  },
  {
    id: "low-stock-margin",
    label: "Slide 3: Peringatan Stok & Margin",
    title: "Cegah Stok Bocor & Minus",
    subtitle:
      "Dapatkan peringatan otomatis saat stok susu atau biji kopi menipis sebelum jam sibuk kedai Anda dimulai.",
  },
];

function PosPrinterIllustration() {
  return (
    <svg
      style={{ width: "100%", maxWidth: "330px", height: "auto" }}
      className="ks-lp-float"
      viewBox="0 0 380 310"
      fill="none"
      role="img"
      aria-label="Ilustrasi mesin kasir mencetak potongan gramasi kopi dan HPP otomatis dengan pemilik kafe mengacungkan jempol"
    >
      <ellipse cx="195" cy="276" rx="135" ry="14" fill="#FFDEB1" fillOpacity="0.45" />

      {/* Accent Stars */}
      <path
        d="M214 48L217 55L224.5 55.8L218.8 60.8L220.4 68L214 64.2L207.6 68L209.2 60.8L203.5 55.8L211 55L214 48Z"
        fill="#DAF39F"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M242 74L243.8 78.2L248.4 78.6L244.9 81.6L245.9 86L242 83.7L238.1 86L239.1 81.6L235.6 78.6L240.2 78.2L242 74Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Curved Lime Motion Accent */}
      <path d="M174 114C185 103 192 88 193 72" stroke="#DAF39F" strokeWidth="6" strokeLinecap="round" />
      <path d="M174 114C185 103 192 88 193 72" stroke="#172019" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M164 106C172 98 177 87 178 76"
        stroke="#172019"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />

      {/* Printed Receipt */}
      <path
        d="M62 42C88 46 114 38 142 42C146 66 138 92 146 118L82 134C74 108 78 74 62 42Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <line x1="80" y1="60" x2="122" y2="57" stroke="#172019" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="82" y="69" width="52" height="16" rx="4" fill="#DAF39F" stroke="#172019" strokeWidth="1.6" />
      <text x="87" y="80" fill="#172019" fontWeight="800" fontSize="8.5">
        -18g Kopi
      </text>
      <text x="85" y="100" fill="#3F6212" fontWeight="800" fontSize="10.5">
        Rp7.800
      </text>
      <line x1="86" y1="109" x2="128" y2="104" stroke="#525252" strokeWidth="2" strokeLinecap="round" />

      {/* POS Terminal Body (Pastel Peach-Warm) */}
      <path
        d="M56 136C46 154 50 184 68 205L172 274L188 262L74 132L56 136Z"
        fill="#172019"
        stroke="#172019"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M68 128L154 108C162 106 170 110 175 117L254 228C259 235 257 245 249 249L176 274C169 276 161 274 156 268L68 158C61 149 61 136 68 128Z"
        fill="#FFDEB1"
        stroke="#172019"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Screen + Lime Checkmark */}
      <path
        d="M88 134L148 120L178 162L118 178L88 134Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="133" cy="149" r="14" fill="#DAF39F" stroke="#172019" strokeWidth="2" />
      <path
        d="M126.5 149.5L131 154L140 144.5"
        stroke="#172019"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Keypad */}
      <path
        d="M128 190L186 174L228 228L170 246L128 190Z"
        fill="#FAF9F6"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line x1="147" y1="185" x2="189" y2="240" stroke="#172019" strokeWidth="1.8" />
      <line x1="166" y1="179" x2="208" y2="234" stroke="#172019" strokeWidth="1.8" />
      <line x1="141" y1="207" x2="199" y2="191" stroke="#172019" strokeWidth="1.8" />
      <line x1="155" y1="226" x2="213" y2="210" stroke="#172019" strokeWidth="1.8" />

      {/* Barista Character (Lavender Pants #EBD4FF) */}
      <path
        d="M276 264C266 264 260 269 260 273H286V264H276Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M306 266C298 266 294 270 294 274H322C322 269 315 266 306 266Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M282 184L274 264H288L298 208L304 266H318L320 184H282Z"
        fill="#EBD4FF"
        stroke="#172019"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <line x1="298" y1="186" x2="298" y2="208" stroke="#172019" strokeWidth="2" />

      {/* Striped Shirt */}
      <path
        d="M278 126C282 120 316 120 322 126L334 156L322 162L318 185H282L278 158L254 148L260 137L278 142V126Z"
        fill="#FFFFFF"
        stroke="#172019"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <line x1="280" y1="135" x2="320" y2="135" stroke="#172019" strokeWidth="2" />
      <line x1="279" y1="144" x2="321" y2="144" stroke="#172019" strokeWidth="2" />
      <line x1="280" y1="153" x2="320" y2="153" stroke="#172019" strokeWidth="2" />
      <line x1="281" y1="162" x2="319" y2="162" stroke="#172019" strokeWidth="2" />
      <line x1="282" y1="171" x2="318" y2="171" stroke="#172019" strokeWidth="2" />
      <path
        d="M322 132L342 154L320 172"
        stroke="#172019"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M254 146C248 146 245 142 246 136C247 131 251 129 253 134L255 139L258 141V148L254 146Z"
        fill="#FFDEB1"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="300" cy="105" r="14" fill="#FFDEB1" stroke="#172019" strokeWidth="2.3" />
      <path
        d="M286 103C286 93 294 88 304 89C312 90 316 96 314 103C311 98 304 97 296 98C291 99 288 101 286 103Z"
        fill="#172019"
        stroke="#172019"
        strokeWidth="1.8"
      />
      <circle cx="295" cy="104" r="1.5" fill="#172019" />
      <circle cx="303" cy="104" r="1.5" fill="#172019" />
      <path d="M295 110C297.5 112.5 301.5 112.5 304 110" stroke="#172019" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function PrecisionScaleIllustration() {
  return (
    <svg
      style={{ width: "100%", maxWidth: "330px", height: "auto" }}
      viewBox="0 0 380 310"
      fill="none"
      role="img"
      aria-label="Ilustrasi timbangan kopi digital presisi 18.0g dengan kartu resep BOM"
    >
      <ellipse cx="190" cy="274" rx="135" ry="14" fill="#DAF39F" fillOpacity="0.6" />

      <g transform="translate(46, 44)">
        <rect x="4" y="4" width="132" height="48" rx="12" fill="#172019" />
        <rect width="132" height="48" rx="12" fill="#FFFFFF" stroke="#172019" strokeWidth="2.2" />
        <circle cx="24" cy="24" r="11" fill="#FFDEB1" stroke="#172019" strokeWidth="1.8" />
        <text x="43" y="21" fill="#172019" fontWeight="700" fontSize="10">
          Arabica House
        </text>
        <text x="43" y="35" fill="#3F6212" fontWeight="700" fontSize="9.5">
          18.0g · Rp3.240
        </text>
      </g>

      <g transform="translate(202, 62)">
        <rect x="4" y="4" width="132" height="48" rx="12" fill="#172019" />
        <rect width="132" height="48" rx="12" fill="#EBD4FF" stroke="#172019" strokeWidth="2.2" />
        <circle cx="24" cy="24" r="11" fill="#FFFFFF" stroke="#172019" strokeWidth="1.8" />
        <text x="43" y="21" fill="#172019" fontWeight="700" fontSize="10">
          Fresh Milk
        </text>
        <text x="43" y="35" fill="#172019" fontWeight="600" fontSize="9.5">
          150ml · Rp3.150
        </text>
      </g>

      <path
        d="M112 96V134H152"
        stroke="#172019"
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      <path
        d="M268 114V142H228"
        stroke="#172019"
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />

      <path
        d="M74 176L118 144H262L306 176V228C306 237 299 244 290 244H90C81 244 74 237 74 228V176Z"
        fill="#FAF9F6"
        stroke="#172019"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M92 172L124 150H256L288 172H92Z"
        fill="#CCE7F5"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="86" y="184" width="208" height="48" rx="10" fill="#172019" />
      <text x="108" y="216" fill="#DAF39F" fontWeight="800" fontSize="25" letterSpacing="1">
        18.0g
      </text>
      <rect x="206" y="196" width="76" height="24" rx="12" fill="#DAF39F" />
      <text x="214" y="211.5" fill="#172019" fontWeight="800" fontSize="9.5">
        HPP 28,4%
      </text>
    </svg>
  );
}

function MarginAlertIllustration() {
  return (
    <svg
      style={{ width: "100%", maxWidth: "330px", height: "auto" }}
      viewBox="0 0 380 310"
      fill="none"
      role="img"
      aria-label="Ilustrasi peringatan stok menipis otomatis dan grafik margin profit"
    >
      <ellipse cx="190" cy="274" rx="130" ry="14" fill="#EBD4FF" fillOpacity="0.5" />

      <path
        d="M74 72L77 79L84.5 79.8L78.8 84.8L80.4 92L74 88.2L67.6 92L69.2 84.8L63.5 79.8L71 79L74 72Z"
        fill="#DAF39F"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M312 186L314.5 192L321 192.6L316 196.8L317.4 203L312 199.7L306.6 203L308 196.8L303 192.6L309.5 192L312 186Z"
        fill="#FFDEB1"
        stroke="#172019"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      <rect x="98" y="44" width="192" height="214" rx="22" fill="#172019" />
      <rect x="92" y="38" width="192" height="214" rx="22" fill="#FFFFFF" stroke="#172019" strokeWidth="2.5" />

      <text x="110" y="66" fill="#172019" fontWeight="800" fontSize="12">
        Margin &amp; Stok
      </text>
      <rect x="218" y="53" width="48" height="18" rx="9" fill="#DAF39F" stroke="#172019" strokeWidth="1.5" />
      <text x="225" y="65" fill="#172019" fontWeight="800" fontSize="8.5">
        +14,2%
      </text>

      <rect x="114" y="128" width="22" height="44" rx="6" fill="#F0F0F0" stroke="#172019" strokeWidth="1.8" />
      <rect x="146" y="110" width="22" height="62" rx="6" fill="#EBD4FF" stroke="#172019" strokeWidth="1.8" />
      <rect x="178" y="96" width="22" height="76" rx="6" fill="#FFDEB1" stroke="#172019" strokeWidth="1.8" />
      <rect x="210" y="82" width="22" height="90" rx="6" fill="#DAF39F" stroke="#172019" strokeWidth="1.8" />
      <rect x="242" y="90" width="22" height="82" rx="6" fill="#CCE7F5" stroke="#172019" strokeWidth="1.8" />
      <line x1="108" y1="174" x2="268" y2="174" stroke="#172019" strokeWidth="2" strokeLinecap="round" />

      <g transform="translate(64, 190)">
        <rect x="4" y="4" width="236" height="46" rx="14" fill="#172019" />
        <rect width="236" height="46" rx="14" fill="#FFDEB1" stroke="#172019" strokeWidth="2.2" />
        <circle cx="24" cy="23" r="11" fill="#FFFFFF" stroke="#172019" strokeWidth="1.8" />
        <text x="21.5" y="27" fill="#172019" fontWeight="800" fontSize="12">
          !
        </text>
        <text x="44" y="20" fill="#172019" fontWeight="800" fontSize="10.5">
          Stok Susu Menipis
        </text>
        <text x="44" y="34" fill="#404040" fontWeight="600" fontSize="9">
          Sisa 1.200ml · Waktunya Restock
        </text>
      </g>
    </svg>
  );
}

export function AuthShowcase({ onPreviewOutlet }: { readonly onPreviewOutlet: () => void }) {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const current = SHOWCASE_SLIDES[activeSlide]!;

  return (
    <section className="ks-auth-left" aria-label="Sorotan fitur KalaStock">
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
        <Link href="/" className="ks-auth-brand">
          <span className="ks-auth-brand-box">
            <Image src="/logo.png" alt="Logo KalaStock" width={24} height={22} priority />
          </span>
          <span>kalastock</span>
        </Link>

        <button type="button" className="ks-auth-demo-pill" onClick={onPreviewOutlet}>
          <span>Demo Outlet</span>
          <span aria-hidden="true">→</span>
        </button>
      </header>

      <div className="ks-auth-carousel">
        <div className="ks-auth-slide" data-active={activeSlide === 0 ? "true" : "false"}>
          <PosPrinterIllustration />
        </div>
        <div className="ks-auth-slide" data-active={activeSlide === 1 ? "true" : "false"}>
          <PrecisionScaleIllustration />
        </div>
        <div className="ks-auth-slide" data-active={activeSlide === 2 ? "true" : "false"}>
          <MarginAlertIllustration />
        </div>
      </div>

      <div style={{ textAlign: "center", maxWidth: "340px", margin: "0 auto" }}>
        <div className="ks-auth-dots" role="tablist" aria-label="Pilih slide fitur KalaStock">
          {SHOWCASE_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-label={slide.label}
              aria-selected={activeSlide === idx}
              className="ks-auth-dot"
              onClick={() => setActiveSlide(idx)}
            />
          ))}
        </div>

        <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ks-primary-foreground)" }}>
          {current.title}
        </h2>
        <p style={{ margin: "8px 0 0", fontSize: "13px", color: "var(--ks-muted)", lineHeight: 1.55 }}>
          {current.subtitle}
        </p>
      </div>
    </section>
  );
}
