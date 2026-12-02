import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "KalaStock — Smart Inventory & Recipe Costing",
  description: "Back-office SaaS F&B untuk stok, resep bertingkat, produksi, dan HPP bahan.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
