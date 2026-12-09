export type ShowcaseTabId = "resep" | "csv" | "stok";

export interface ShowcaseDeductionChip {
  readonly label: string;
  readonly variant: "lime" | "sky" | "peach" | "lavender";
}

export interface ShowcaseMenuPreset {
  readonly id: "kopi-susu" | "matcha-latte" | "butter-croissant";
  readonly name: string;
  readonly sellingPriceIdr: number;
  readonly sliderIngredientName: string;
  readonly sliderUnitLabel: string;
  readonly baseUnitPriceIdr: number;
  /** Quantity of slider ingredient consumed per serving (in base fraction of slider unit, e.g. 0.150 L = 150 ml). */
  readonly ingredientQtyInSliderUnits: number;
  /** Fixed cost of all other recipe components per serving (IDR). */
  readonly otherIngredientsCostIdr: number;
  readonly deductions: readonly ShowcaseDeductionChip[];
}

export const SHOWCASE_MENU_PRESETS: readonly ShowcaseMenuPreset[] = [
  {
    id: "kopi-susu",
    name: "Es Kopi Susu",
    sellingPriceIdr: 22_000,
    sliderIngredientName: "Harga Susu UHT / Liter",
    sliderUnitLabel: "L",
    baseUnitPriceIdr: 18_000,
    ingredientQtyInSliderUnits: 0.15, // 150 ml -> Rp2.700 at base
    otherIngredientsCostIdr: 5_100, // 18g Espresso (3960) + 20ml Gula Aren (640) + Cup (500) -> total Rp7.800
    deductions: [
      { label: "−18g House Blend", variant: "peach" },
      { label: "−150ml Susu UHT", variant: "sky" },
      { label: "−20ml Gula Aren", variant: "lavender" },
    ],
  },
  {
    id: "matcha-latte",
    name: "Matcha Latte",
    sellingPriceIdr: 28_000,
    sliderIngredientName: "Harga Susu Segar / Liter",
    sliderUnitLabel: "L",
    baseUnitPriceIdr: 22_000,
    ingredientQtyInSliderUnits: 0.18, // 180 ml -> Rp3.960 at base (+10% -> Rp4.356)
    otherIngredientsCostIdr: 6_200, // 8g Uji Matcha (5400) + 15ml Simple Syrup (300) + Cup (500) -> base 10.160, +10% 10.556
    deductions: [
      { label: "−8g Uji Matcha", variant: "lime" },
      { label: "−180ml Fresh Milk", variant: "sky" },
      { label: "−15ml Simple Syrup", variant: "peach" },
    ],
  },
  {
    id: "butter-croissant",
    name: "Butter Croissant",
    sellingPriceIdr: 25_000,
    sliderIngredientName: "Harga Unsalted Butter / Kg",
    sliderUnitLabel: "Kg",
    baseUnitPriceIdr: 140_000,
    ingredientQtyInSliderUnits: 0.035, // 35 g -> Rp4.900 at base (-20% -> Rp3.920)
    otherIngredientsCostIdr: 4_800, // 65g Tepung + Ragi + Paper Bag -> -20% = Rp8.720
    deductions: [
      { label: "−35g French Butter", variant: "lime" },
      { label: "−65g Tepung Protein", variant: "peach" },
      { label: "−1 pcs Paper Bag", variant: "lavender" },
    ],
  },
];

export interface SimulatedMenuMetrics {
  readonly simulatedUnitPriceIdr: number;
  readonly hppIdr: number;
  readonly grossProfitIdr: number;
  readonly foodCostPct: number;
  readonly grossMarginPct: number;
  readonly isHealthyMargin: boolean;
}

export function computeSimulatedMenuMetrics(
  preset: ShowcaseMenuPreset,
  deltaPercent: number,
): SimulatedMenuMetrics {
  const simulatedUnitPriceIdr = Math.round((preset.baseUnitPriceIdr * (100 + deltaPercent)) / 100);
  const sliderIngredientCost = Math.round(
    simulatedUnitPriceIdr * preset.ingredientQtyInSliderUnits,
  );
  const hppIdr = preset.otherIngredientsCostIdr + sliderIngredientCost;
  const grossProfitIdr = preset.sellingPriceIdr - hppIdr;
  const foodCostPct = Number(((hppIdr / preset.sellingPriceIdr) * 100).toFixed(1));
  const grossMarginPct = Number((100 - foodCostPct).toFixed(1));

  return {
    simulatedUnitPriceIdr,
    hppIdr,
    grossProfitIdr,
    foodCostPct,
    grossMarginPct,
    isHealthyMargin: grossMarginPct >= 60,
  };
}

export function formatIdrInteger(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  const grouped = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${isNeg ? "-" : ""}Rp${grouped}`;
}

export const CSV_PREVIEW_ROWS = [
  {
    menu: "Es Kopi Susu Gula Aren",
    qty: "× 42 cup",
    deduction: "Potong: −756g Kopi · −6.300ml Susu · −840ml Gula Aren",
    hpp: "HPP Rp327.600",
    variant: "lime" as const,
  },
  {
    menu: "Iced Americano",
    qty: "× 19 cup",
    deduction: "Potong: −342g Kopi · −19 pcs Cup",
    hpp: "HPP Rp84.740",
    variant: "lavender" as const,
  },
  {
    menu: "Matcha Oat Latte",
    qty: "× 14 cup",
    deduction: "Potong: −112g Matcha Uji · −2.240ml Oat Milk",
    hpp: "HPP Rp169.400",
    variant: "peach" as const,
  },
] as const;

export const STOCK_ALERT_CARDS = [
  {
    badge: "Normal",
    meta: "Aman 6 Hari",
    title: "Espresso House Blend",
    desc: "Stok fisik dan kartu stok sinkron 100% pasca-opname shift malam.",
    qtyLabel: "Sisa Stok",
    qtyValue: "8.400 g",
    qtyTone: "normal" as const,
    variant: "lime" as const,
  },
  {
    badge: "Stok Rendah",
    meta: "Min: 3.000 ml",
    title: "Susu UHT Full Cream",
    desc: "Cukup untuk ±8 cup lagi. Ringkasan belanja terkirim via Daily Digest & Telegram.",
    qtyLabel: "Sisa Stok",
    qtyValue: "1.200 ml",
    qtyTone: "warning" as const,
    variant: "peach" as const,
  },
  {
    badge: "Settlement Aktif",
    meta: "Nota Telat",
    title: "Sirup Vanilla",
    desc: "Penjualan tetap jalan tanpa diblokir; defisit otomatis lunas saat nota supplier masuk.",
    qtyLabel: "Defisit Sementara",
    qtyValue: "−120 ml",
    qtyTone: "danger" as const,
    variant: "lavender" as const,
  },
] as const;
