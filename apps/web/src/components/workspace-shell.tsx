"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  apiFetch,
  clearTenantSelector,
  getSavedTenantSelector,
  type TenantSelector,
} from "../lib/api-client";

interface NavGroup {
  readonly title: string;
  readonly items: readonly { readonly href: string; readonly label: string }[];
}

const NAV_GROUPS: readonly NavGroup[] = [
  {
    title: "Ringkasan",
    items: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/anomalies", label: "Pusat Anomali" },
    ],
  },
  {
    title: "Persediaan",
    items: [
      { href: "/catalog", label: "Katalog Bahan & Menu" },
      { href: "/purchasing", label: "Pembelian & Saldo Awal" },
      { href: "/inventory", label: "Stok & Kartu Mutasi" },
    ],
  },
  {
    title: "Dapur",
    items: [
      { href: "/recipes", label: "Resep & HPP Bahan" },
      { href: "/production", label: "Produksi Batch" },
    ],
  },
  {
    title: "Penjualan & Rekonsiliasi",
    items: [
      { href: "/sales", label: "Penjualan & Refund" },
      { href: "/imports", label: "Impor CSV POS" },
      { href: "/reconciliation", label: "Waste & Stock Opname" },
    ],
  },
];

export function WorkspaceShell({
  pageTitle,
  subtitle,
  children,
}: {
  readonly pageTitle: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [tenant, setTenant] = useState<TenantSelector | null>(null);

  useEffect(() => {
    setTenant(getSavedTenantSelector());
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", { method: "POST", tenant: null });
    } catch {
      // Ignore logout network error and clear local tenant selector anyway
    } finally {
      clearTenantSelector();
      setLoggingOut(false);
      router.push("/login");
    }
  }

  return (
    <div className="ks-shell">
      <aside
        className="ks-sidebar"
        data-open={menuOpen ? "true" : "false"}
        aria-label="Navigasi utama KalaStock"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link
            href="/dashboard"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "20px",
              fontWeight: 800,
              color: "var(--ks-text)",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: "26px",
                height: "26px",
                borderRadius: "8px",
                backgroundColor: "var(--ks-primary)",
                color: "var(--ks-primary-foreground)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "14px",
                fontWeight: 800,
              }}
            >
              K
            </span>
            KalaStock
          </Link>
          <button
            type="button"
            className="ks-btn ks-btn-secondary ks-mobile-menu-btn"
            style={{ padding: "4px 10px" }}
            onClick={() => setMenuOpen(false)}
            aria-label="Tutup menu navigasi"
          >
            ✕
          </button>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.title} style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <div className="ks-nav-group-title">{group.title}</div>
              {group.items.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="ks-nav-link"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => setMenuOpen(false)}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div style={{ borderTop: "1px solid var(--ks-border)", paddingTop: "12px" }}>
          <button
            type="button"
            className="ks-btn ks-btn-secondary"
            style={{ width: "100%" }}
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </aside>

      <div className="ks-main">
        <header className="ks-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              type="button"
              className="ks-btn ks-btn-secondary ks-mobile-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Buka menu navigasi"
              aria-expanded={menuOpen}
            >
              ☰ Menu
            </button>
            <div>
              <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>{pageTitle}</h1>
              {subtitle ? (
                <p style={{ margin: 0, fontSize: "13px", color: "var(--ks-muted)" }}>{subtitle}</p>
              ) : null}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px" }}>
            {tenant ? (
              <span className="ks-badge" data-tone="info">
                Org #{tenant.organizationId} · Outlet #{tenant.outletId}
              </span>
            ) : (
              <Link href="/onboarding" className="ks-btn ks-btn-primary">
                Setup Outlet
              </Link>
            )}
          </div>
        </header>

        <main className="ks-content">{children}</main>
      </div>
    </div>
  );
}
