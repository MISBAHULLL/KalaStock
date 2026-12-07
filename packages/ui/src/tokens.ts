
/**
 * KalaStock Design System
 *
 * Visual Direction:
 * Modern Minimal Pastel SaaS
 *
 * Brand Colors:
 * Lime Green, Lavender, Peach, and Sky Blue.
 *
 * Do NOT repeat raw hex colors inside feature components.
 * Consume CSS variables or these design tokens.
 *
 * Update docs/DESIGN_SYSTEM.md §2 to match this palette
 * after the visual direction has been approved.
 */

export const designTokens = {
  colors: {
    // ==========================================
    // 1. PRIMARY BRAND
    // ==========================================

    primary: "#DAF39F",
    primaryHover: "#C6E77E",
    primaryActive: "#AFD65B",
    primarySoft: "#EDF8D0",
    primaryForeground: "#172019",
    primaryStrong: "#3F6212",

    // ==========================================
    // 2. SECONDARY BRAND — LAVENDER
    // ==========================================

    secondary: "#EBD4FF",
    secondaryHover: "#D8B4FE",
    secondarySoft: "#FAF5FF",
    secondaryForeground: "#172019",

    // ==========================================
    // 3. TERTIARY BRAND — PEACH
    // ==========================================

    tertiary: "#FFDEB1",
    tertiaryHover: "#FDBA74",
    tertiarySoft: "#FFF7ED",
    tertiaryForeground: "#172019",

    // ==========================================
    // 4. SUPPORTING ACCENT — SKY BLUE
    // ==========================================

    accent: "#CCE7F5",
    accentHover: "#A5D8EF",
    accentSoft: "#F0F9FF",
    accentForeground: "#172019",

    // ==========================================
    // 5. NEUTRAL & SURFACE
    // ==========================================

    text: "#171717",
    textSecondary: "#404040",
    muted: "#525252",
    placeholder: "#737373",

    surface: "#F6F6F6",
    surfaceSecondary: "#F0F0F0",
    card: "#FFFFFF",

    border: "#E5E5E5",
    borderStrong: "#D4D4D4",
    inputBorder: "#737373",

    // ==========================================
    // 6. INTERACTION STATES
    // ==========================================

    focusRing: "#3F6212",

    disabledBg: "#E5E5E5",
    disabledText: "#737373",

    inverse: "#171717",
    inverseForeground: "#FFFFFF",

    // ==========================================
    // 7. SIDEBAR & NAVIGATION
    // ==========================================

    sidebar: "#F6F6F6",
    sidebarForeground: "#171717",
    sidebarHover: "#EDF8D0",
    sidebarActive: "#DAF39F",
    sidebarActiveForeground: "#172019",
    sidebarBorder: "#E5E5E5",

    // ==========================================
    // 8. SUCCESS
    // ==========================================

    successBg: "#DCFCE7",
    successText: "#166534",
    successSolid: "#166534",
    successForeground: "#FFFFFF",

    // ==========================================
    // 9. WARNING
    // ==========================================

    warningBg: "#FEF3C7",
    warningText: "#92400E",
    warningSolid: "#92400E",
    warningForeground: "#FFFFFF",

    // ==========================================
    // 10. DANGER & DESTRUCTIVE
    // ==========================================

    dangerBg: "#FEE2E2",
    dangerText: "#B91C1C",
    dangerSolid: "#B91C1C",
    dangerHover: "#991B1B",
    dangerForeground: "#FFFFFF",

    // ==========================================
    // 11. INFORMATION
    // ==========================================

    infoBg: "#E0F2FE",
    infoText: "#075985",
    infoSolid: "#075985",
    infoForeground: "#FFFFFF",

    // ==========================================
    // 12. NEUTRAL STATUS
    // ==========================================

    neutralBg: "#F0F0F0",
    neutralText: "#404040",

    // ==========================================
    // 13. DATA VISUALIZATION
    // ==========================================

    chart1: "#759C2D",
    chart2: "#9333EA",
    chart3: "#EA580C",
    chart4: "#0284C7",
    chart5: "#525252",

    chart1Soft: "#DAF39F",
    chart2Soft: "#EBD4FF",
    chart3Soft: "#FFDEB1",
    chart4Soft: "#CCE7F5",
    chart5Soft: "#E5E5E5",

    chartGrid: "#E5E5E5",
    chartAxis: "#525252",
  },

  // ============================================
  // SPACING
  // ============================================

  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "24px",
    "2xl": "32px",
    "3xl": "48px",
    "4xl": "64px",
    "5xl": "96px",
  },

  // ============================================
  // BORDER RADIUS
  // ============================================

  radius: {
    xs: "4px",
    sm: "6px",
    md: "8px",
    lg: "12px",
    xl: "16px",
    "2xl": "24px",
    full: "9999px",
  },

  // ============================================
  // TYPOGRAPHY
  // ============================================

  fontSize: {
    xs: "12px",
    sm: "14px",
    base: "16px",
    lg: "20px",
    xl: "24px",
    "2xl": "32px",
    "3xl": "40px",
    "4xl": "48px",
    "5xl": "64px",
  },

  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },

  lineHeight: {
    tight: "1.2",
    normal: "1.5",
    relaxed: "1.75",
  },

  fontFamily: {
    sans: 'var(--font-sans, system-ui), sans-serif',
    mono: 'var(--font-mono, ui-monospace), monospace',
  },

  // ============================================
  // SHADOW
  // ============================================

  shadow: {
    none: "none",
    xs: "0 1px 2px rgba(0, 0, 0, 0.03)",
    sm: "0 2px 6px rgba(0, 0, 0, 0.05)",
    md: "0 4px 12px rgba(0, 0, 0, 0.06)",
    lg: "0 8px 24px rgba(0, 0, 0, 0.08)",
    xl: "0 16px 40px rgba(0, 0, 0, 0.10)",
  },

  // ============================================
  // RESPONSIVE BREAKPOINTS
  // ============================================

  breakpoints: {
    sm: "640px",
    md: "768px",
    lg: "1024px",
    xl: "1280px",
    "2xl": "1536px",
  },

  // ============================================
  // MOTION & TRANSITIONS
  // ============================================

  motion: {
    durationFast: "120ms",
    durationNormal: "200ms",
    durationSlow: "300ms",

    easeIn: "cubic-bezier(0.4, 0, 1, 1)",
    easeOut: "cubic-bezier(0, 0, 0.2, 1)",
    easeInOut: "cubic-bezier(0.4, 0, 0.2, 1)",
  },
} as const;

// ==============================================
// SEMANTIC STATUS TYPES
// ==============================================

export type SemanticTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral";

export interface StatusLabelMeta {
  readonly label: string;
  readonly tone: SemanticTone;
}

// ==============================================
// SEMANTIC STATUS COLORS
// ==============================================

export const STATUS_COLORS = {
  success: {
    background: designTokens.colors.successBg,
    foreground: designTokens.colors.successText,
  },
  warning: {
    background: designTokens.colors.warningBg,
    foreground: designTokens.colors.warningText,
  },
  danger: {
    background: designTokens.colors.dangerBg,
    foreground: designTokens.colors.dangerText,
  },
  info: {
    background: designTokens.colors.infoBg,
    foreground: designTokens.colors.infoText,
  },
  neutral: {
    background: designTokens.colors.neutralBg,
    foreground: designTokens.colors.neutralText,
  },
} as const satisfies Record<
  SemanticTone,
  {
    readonly background: string;
    readonly foreground: string;
  }
>;

/**
 * Indonesian status labels.
 *
 * Always render text labels alongside tone so state
 * is never communicated by color alone.
 */

export const STATUS_LABELS: Readonly<
  Record<string, StatusLabelMeta>
> = {
  FINAL: {
    label: "Biaya Final",
    tone: "success",
  },
  COMPLETE_ACTUAL: {
    label: "HPP Aktual",
    tone: "success",
  },
  ACTUAL: {
    label: "Aktual",
    tone: "success",
  },
  PROVISIONAL: {
    label: "Biaya Sementara",
    tone: "warning",
  },
  ESTIMATED: {
    label: "Estimasi",
    tone: "warning",
  },
  UNCOSTED: {
    label: "Biaya belum lengkap",
    tone: "danger",
  },
  INCOMPLETE: {
    label: "Biaya belum lengkap",
    tone: "danger",
  },
  NOT_APPLICABLE: {
    label: "N/A (Harga Jual Rp0)",
    tone: "neutral",
  },
  OPEN: {
    label: "Terbuka",
    tone: "danger",
  },
  PARTIAL: {
    label: "Sebagian Lunas",
    tone: "warning",
  },
  SETTLED: {
    label: "Defisit Lunas",
    tone: "success",
  },
  INVESTIGATING: {
    label: "Dalam Investigasi",
    tone: "info",
  },
  RESOLVED: {
    label: "Selesai Investigasi",
    tone: "success",
  },
  DRAFT: {
    label: "Draf",
    tone: "neutral",
  },
  PUBLISHED: {
    label: "Aktif (Published)",
    tone: "success",
  },
  POSTED: {
    label: "Terposting",
    tone: "success",
  },
  FAILED: {
    label: "Gagal / Loss",
    tone: "danger",
  },
  PENDING: {
    label: "Menunggu Persetujuan",
    tone: "warning",
  },
  MANUAL_REVIEW_REQUIRED: {
    label: "Perlu Tinjauan Manual",
    tone: "danger",
  },
  COMPLETED: {
    label: "Selesai",
    tone: "success",
  },
  COMPLETED_WITH_ERRORS: {
    label: "Selesai dengan Catatan",
    tone: "warning",
  },
};

// ==============================================
// STATUS UTILITIES
// ==============================================

export function getStatusLabel(
  status: string,
): StatusLabelMeta {
  return Object.prototype.hasOwnProperty.call(
    STATUS_LABELS,
    status,
  )
    ? STATUS_LABELS[status] ?? {
        label: status,
        tone: "neutral",
      }
    : {
        label: status,
        tone: "neutral",
      };
}

export function getStatusColors(tone: SemanticTone) {
  return STATUS_COLORS[tone];
}
