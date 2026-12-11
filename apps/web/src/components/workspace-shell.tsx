"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  apiFetch,
  clearTenantSelector,
  getSavedTenantSelector,
  type TenantSelector,
} from "../lib/api-client";

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: "grid" | "box" | "cart" | "book" | "layers" | "receipt" | "upload" | "check" | "tag" | "bell";
}

const PRIMARY_NAV: readonly NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/inventory", label: "Inventory", icon: "box" },
  { href: "/purchasing", label: "Purchasing", icon: "cart" },
  { href: "/recipes", label: "Recipes & HPP", icon: "book" },
  { href: "/production", label: "Production", icon: "layers" },
  { href: "/sales", label: "Sales", icon: "receipt" },
  { href: "/reports", label: "Reports", icon: "book" },
  { href: "/imports", label: "CSV Import", icon: "upload" },
  { href: "/reconciliation", label: "Opname & Waste", icon: "check" },
];

const SECONDARY_NAV: readonly NavItem[] = [
  { href: "/catalog", label: "Katalog Item", icon: "tag" },
  { href: "/anomalies", label: "Anomali", icon: "bell" },
  { href: "/team", label: "Team & Audit", icon: "check" },
  { href: "/settings", label: "Settings", icon: "layers" },
  { href: "/ui-kit", label: "UI Kit", icon: "grid" },
];

function NavIcon({ name }: { readonly name: NavItem["icon"] }) {
  const common = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "grid":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "box":
      return (
        <svg {...common}>
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );
    case "cart":
      return (
        <svg {...common}>
          <circle cx="8" cy="20" r="1.5" />
          <circle cx="18" cy="20" r="1.5" />
          <path d="M2 3h3l2.4 12.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.5L22 7H6" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          <path d="m12 2 9 5-9 5-9-5 9-5Z" />
          <path d="m3 12 9 5 9-5" />
          <path d="m3 17 9 5 9-5" />
        </svg>
      );
    case "receipt":
      return (
        <svg {...common}>
          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
          <path d="M8 7h8" />
          <path d="M8 11h8" />
          <path d="M8 15h5" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "tag":
      return (
        <svg {...common}>
          <path d="M12 2H2v10l9.3 9.3a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z" />
          <circle cx="7.5" cy="7.5" r="1.2" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      );
  }
}

interface WorkspaceProfileSummary {
  readonly outlet: {
    readonly name: string;
  };
  readonly role: string;
  readonly trial?: {
    readonly mode: "SHARED_DEMO" | "PRIVATE_TRIAL" | "SUBSCRIBED";
    readonly daysRemaining: number | null;
    readonly isExpired: boolean;
  };
}

export function WorkspaceShell({
  pageTitle,
  subtitle,
  headerAction,
  children,
}: {
  readonly pageTitle: string;
  readonly subtitle?: string;
  readonly headerAction?: ReactNode;
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [tenant, setTenant] = useState<TenantSelector | null>(null);
  const [workspaceProfile, setWorkspaceProfile] = useState<WorkspaceProfileSummary | null>(null);

  useEffect(() => {
    const saved = getSavedTenantSelector();
    setTenant(saved);
    if (!saved) return;

    let active = true;
    void apiFetch<WorkspaceProfileSummary>("/workspace")
      .then((profile) => {
        if (active) setWorkspaceProfile(profile);
      })
      .catch(() => {
        // Non-blocking topbar metadata fetch
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", { method: "POST", tenant: null });
    } catch {
      // Clear local selector even if session was already expired
    } finally {
      clearTenantSelector();
      setLoggingOut(false);
      router.push("/login");
    }
  }

  return (
    <div className="ks-shell">
      <a href="#main-content" className="ks-skip-link">
        Lewati ke konten utama
      </a>
      <aside
        className="ks-sidebar"
        data-open={menuOpen ? "true" : "false"}
        aria-label="Navigasi utama KalaStock"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link href="/dashboard" className="ks-brand">
            <span className="ks-brand-mark" aria-hidden="true">
              <Image src="/logo.png" alt="Logo KalaStock" width={24} height={22} priority />
            </span>
            <span>kalastock</span>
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

        <nav style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1 }}>
          <div className="ks-nav-group-title">Workspace</div>
          {PRIMARY_NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="ks-nav-link"
                data-active={isActive ? "true" : "false"}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="ks-nav-divider" role="separator" />

          {SECONDARY_NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="ks-nav-link"
                data-active={isActive ? "true" : "false"}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "8px" }}>
          <button
            type="button"
            className="ks-btn ks-btn-secondary"
            style={{ width: "100%", padding: "7px 12px", fontSize: "13px" }}
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Keluar..." : "Keluar"}
          </button>
          <span style={{ fontSize: "12px", color: "var(--ks-placeholder)", padding: "0 8px" }}>
            © 2026 KalaStock
          </span>
        </div>
      </aside>

      <div className="ks-main">
        <header className="ks-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "200px" }}>
            <button
              type="button"
              className="ks-btn ks-btn-secondary ks-mobile-menu-btn"
              style={{ padding: "7px 12px" }}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Buka menu navigasi"
              aria-expanded={menuOpen}
            >
              ☰
            </button>

            <form
              className="ks-search-pill"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim()) {
                  router.push(`/catalog?q=${encodeURIComponent(searchQuery.trim())}`);
                }
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#737373"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                aria-label="Cari item atau menu"
                placeholder="Cari sesuatu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </form>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            {workspaceProfile?.trial?.mode === "PRIVATE_TRIAL" ? (
              <span
                className="ks-badge"
                style={{
                  backgroundColor:
                    (workspaceProfile.trial.daysRemaining ?? 0) <= 2
                      ? "var(--ks-tertiary-soft)"
                      : "var(--ks-primary-soft)",
                  color:
                    (workspaceProfile.trial.daysRemaining ?? 0) <= 2
                      ? "var(--ks-warning-text)"
                      : "var(--ks-primary-strong)",
                  fontSize: "12px",
                }}
              >
                Demo Privat · Sisa {workspaceProfile.trial.daysRemaining ?? 0} hari
              </span>
            ) : workspaceProfile?.trial?.mode === "SHARED_DEMO" ? (
              <span
                className="ks-badge"
                style={{
                  backgroundColor: "var(--ks-tertiary-soft)",
                  color: "var(--ks-warning-text)",
                  fontSize: "12px",
                }}
              >
                Sandbox Demo Bersama
              </span>
            ) : null}

            {tenant ? (
              <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--ks-text-secondary)" }}>
                {workspaceProfile?.outlet.name ?? "Outlet Utama"}{" "}
                <span className="ks-helper">(#{tenant.outletId})</span>
              </span>
            ) : (
              <Link
                href="/onboarding"
                style={{ fontSize: "13px", fontWeight: 600, color: "var(--ks-primary-strong)" }}
              >
                Setup Outlet →
              </Link>
            )}
            <Link
              href="/settings"
              className="ks-avatar"
              title={workspaceProfile ? `Peran: ${workspaceProfile.role}` : "Akun Workspace"}
              aria-label="Pengaturan akun"
            >
              {(workspaceProfile?.role?.[0] ?? "O").toUpperCase()}
            </Link>
          </div>
        </header>

        <main id="main-content" className="ks-content" tabIndex={-1}>
          <div className="ks-page-header">
            <div>
              <h1 className="ks-page-title">{pageTitle}</h1>
              {subtitle ? <p className="ks-page-subtitle">{subtitle}</p> : null}
            </div>
            {headerAction ? <div>{headerAction}</div> : null}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
