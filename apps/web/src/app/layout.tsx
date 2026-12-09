import type { Metadata } from "next";
import { Barlow_Condensed, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-display",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KalaStock — Smart Inventory & Recipe Costing",
  description:
    "Back-office SaaS F&B untuk stok persediaan, resep bertingkat, produksi, penjualan, dan HPP bahan.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${plusJakartaSans.variable} ${barlowCondensed.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
