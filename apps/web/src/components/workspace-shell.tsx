"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  Palette,
  Receipt,
  Search,
  Settings,
  ShoppingCart,
  Tag,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  apiFetch,
  clearTenantSelector,
  getSavedTenantSelector,
  type TenantSelector,
} from "../lib/api-client";
import { ConfirmDialog } from "./ui-primitives";

type NavIconName =
  | "dashboard"
  | "inventory"
  | "purchasing"
  | "recipes"
  | "production"
  | "sales"
  | "reports"
  | "imports"
  | "reconciliation"
  | "catalog"
  | "anomalies"
  | "team"
  | "settings"
  | "uikit";

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: NavIconName;
}

const PRIMARY_NAV: readonly NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/inventory", label: "Inventory", icon: "inventory" },
  { href: "/purchasing", label: "Purchasing", icon: "purchasing" },
  { href: "/recipes", label: "Recipes & HPP", icon: "recipes" },
  { href: "/production", label: "Production", icon: "production" },
  { href: "/sales", label: "Sales", icon: "sales" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/imports", label: "CSV Import", icon: "imports" },
  { href: "/reconciliation", label: "Opname & Waste", icon: "reconciliation" },
];

const SECONDARY_NAV: readonly NavItem[] = [
  { href: "/catalog", label: "Katalog Item", icon: "catalog" },
  { href: "/anomalies", label: "Anomali", icon: "anomalies" },
  { href: "/team", label: "Team & Audit", icon: "team" },
  { href: "/settings", label: "Settings", icon: "settings" },
  { href: "/ui-kit", label: "UI Kit", icon: "uikit" },
];

function NavIcon({ name }: { readonly name: NavIconName }) {
  const props = { size: 17, strokeWidth: 1.85, "aria-hidden": true as const };

  switch (name) {
    case "dashboard":
      return <LayoutGrid {...props} />;
    case "inventory":
      return <Package {...props} />;
    case "purchasing":
      return <ShoppingCart {...props} />;
    case "recipes":
      return <BookOpen {...props} />;
    case "production":
      return <Layers {...props} />;
    case "sales":
      return <Receipt {...props} />;
    case "reports":
      return <BarChart3 {...props} />;
    case "imports":
      return <Upload {...props} />;
    case "reconciliation":
      return <ClipboardCheck {...props} />;
    case "catalog":
      return <Tag {...props} />;
    case "anomalies":
      return <Bell {...props} />;
    case "team":
      return <Users {...props} />;
    case "settings":
      return <Settings {...props} />;
    case "uikit":
      return <Palette {...props} />;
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
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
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
      setLogoutDialogOpen(false);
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
            style={{ padding: "6px 8px" }}
            onClick={() => setMenuOpen(false)}
            aria-label="Tutup menu navigasi"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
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
            style={{ width: "100%", padding: "8px 12px", fontSize: "13px" }}
            onClick={() => setLogoutDialogOpen(true)}
            disabled={loggingOut}
          >
            <LogOut size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>Keluar</span>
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
              style={{ padding: "7px 10px" }}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Buka menu navigasi"
              aria-expanded={menuOpen}
            >
              <Menu size={17} strokeWidth={2} aria-hidden="true" />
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
              <Search size={16} strokeWidth={2} color="#737373" aria-hidden="true" />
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

        <div className="ks-main-scroll">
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

      <ConfirmDialog
        open={logoutDialogOpen}
        tone="danger"
        icon="logout"
        title="Keluar dari workspace?"
        description="Anda perlu masuk kembali untuk mengakses data outlet."
        confirmLabel="Keluar"
        cancelLabel="Batal"
        busy={loggingOut}
        onCancel={() => setLogoutDialogOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
