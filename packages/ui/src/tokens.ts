/**
 * Semantic design system tokens per docs/DESIGN_SYSTEM.md §2.
 * Do NOT repeat raw hex colors inside feature components; consume CSS variables or these tokens.
 */
export const designTokens = {
  colors: {
    primary: "#0F766E",
    primaryHover: "#115E59",
    primarySoft: "#CCFBF1",
    text: "#0F172A",
    muted: "#475569",
    surface: "#F8FAFC",
    card: "#FFFFFF",
    border: "#CBD5E1",
    warningBg: "#FEF3C7",
    warningText: "#92400E",
    dangerBg: "#FEE2E2",
    dangerText: "#B91C1C",
    successBg: "#DCFCE7",
    successText: "#166534",
    infoBg: "#E0F2FE",
    infoText: "#075985",
  },
  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "24px",
    "2xl": "32px",
    "3xl": "48px",
  },
  radius: {
    sm: "6px",
    md: "8px",
    lg: "12px",
  },
  fontSize: {
    xs: "12px",
    sm: "14px",
    base: "16px",
    lg: "20px",
    xl: "24px",
    "2xl": "32px",
  },
} as const;

export type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusLabelMeta {
  readonly label: string;
  readonly tone: SemanticTone;
}

/**
 * Indonesian status labels (DESIGN_SYSTEM.md §1 & §5).
 * Always render text labels alongside tone so state is never communicated by color alone.
 */
export const STATUS_LABELS: Readonly<Record<string, StatusLabelMeta>> = {
  FINAL: { label: "Biaya Final", tone: "success" },
  COMPLETE_ACTUAL: { label: "HPP Aktual", tone: "success" },
  ACTUAL: { label: "Aktual", tone: "success" },
  PROVISIONAL: { label: "Biaya Sementara", tone: "warning" },
  ESTIMATED: { label: "Estimasi", tone: "warning" },
  UNCOSTED: { label: "Biaya belum lengkap", tone: "danger" },
  INCOMPLETE: { label: "Biaya belum lengkap", tone: "danger" },
  NOT_APPLICABLE: { label: "N/A (Harga Jual Rp0)", tone: "neutral" },
  OPEN: { label: "Terbuka", tone: "danger" },
  PARTIAL: { label: "Sebagian Lunas", tone: "warning" },
  SETTLED: { label: "Defisit Lunas", tone: "success" },
  INVESTIGATING: { label: "Dalam Investigasi", tone: "info" },
  RESOLVED: { label: "Selesai Investigasi", tone: "success" },
  DRAFT: { label: "Draf", tone: "neutral" },
  PUBLISHED: { label: "Aktif (Published)", tone: "success" },
  POSTED: { label: "Terposting", tone: "success" },
  FAILED: { label: "Gagal / Loss", tone: "danger" },
  PENDING: { label: "Menunggu Persetujuan", tone: "warning" },
  MANUAL_REVIEW_REQUIRED: { label: "Perlu Tinjauan Manual", tone: "danger" },
  COMPLETED: { label: "Selesai", tone: "success" },
  COMPLETED_WITH_ERRORS: { label: "Selesai dengan Catatan", tone: "warning" },
};

export function getStatusLabel(status: string): StatusLabelMeta {
  return STATUS_LABELS[status] ?? { label: status, tone: "neutral" };
}
