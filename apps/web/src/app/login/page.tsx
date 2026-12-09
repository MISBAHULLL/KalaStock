"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShowcase } from "../../components/auth-showcase";
import { AlertBanner } from "../../components/ui-primitives";
import { ApiClientError, apiFetch, saveTenantSelector } from "../../lib/api-client";

interface OnboardingResponse {
  readonly organizationId: string;
  readonly outletId: string;
  readonly role: string;
}

const DEMO_OWNER_EMAIL = "owner@kopikala.demo";
const DEMO_OWNER_PASSWORD = "DemoPassword123!";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [organizationName, setOrganizationName] = useState("");
  const [outletName, setOutletName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setNotice(null);
  }

  function handleFillDemoCredentials() {
    setMode("login");
    setEmail(DEMO_OWNER_EMAIL);
    setPassword(DEMO_OWNER_PASSWORD);
    setError(null);
    setNotice("Kredensial demo lokal (Kopi Kala Kemang) siap. Klik Masuk ke Dashboard untuk melanjutkan.");
  }

  async function handleForgotPassword() {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError("Masukkan alamat email bisnis terlebih dahulu untuk meminta tautan pemulihan kata sandi.");
      return;
    }

    setRecoveryBusy(true);
    try {
      const res = await apiFetch<{ message?: string }>("/auth/recovery/request", {
        method: "POST",
        tenant: null,
        body: { email: email.trim() },
      });
      setNotice(
        res.message ??
          "Jika email terdaftar, tautan pemulihan kata sandi telah diproses oleh sistem.",
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : "Gagal memproses permintaan pemulihan kata sandi.",
      );
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === "register") {
        await apiFetch("/auth/register", {
          method: "POST",
          tenant: null,
          body: { email: email.trim(), password },
        });
        await apiFetch("/auth/login", {
          method: "POST",
          tenant: null,
          body: { email: email.trim(), password },
        });

        const orgTrimmed = organizationName.trim();
        const outletTrimmed = outletName.trim();
        if (orgTrimmed && outletTrimmed) {
          const created = await apiFetch<OnboardingResponse>("/organizations", {
            method: "POST",
            tenant: null,
            body: {
              name: orgTrimmed,
              outletName: outletTrimmed,
              timezone: "Asia/Jakarta",
              currency: "IDR",
            },
          });
          saveTenantSelector({
            organizationId: created.organizationId,
            outletId: created.outletId,
          });
          setNotice(`Outlet "${outletTrimmed}" berhasil dibuat. Membuka Dashboard...`);
          router.push("/dashboard");
        } else {
          setNotice("Akun berhasil dibuat. Mengarahkan ke langkah setup outlet...");
          router.push("/onboarding");
        }
      } else {
        await apiFetch("/auth/login", {
          method: "POST",
          tenant: null,
          body: { email: email.trim(), password },
        });
        router.push("/dashboard");
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.message} (${err.code})`);
      } else {
        setError("Terjadi gangguan jaringan saat menghubungi server KalaStock.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ks-auth-page">
      <a href="#auth-form-main" className="ks-skip-link">
        Lewati ke formulir autentikasi
      </a>

      {/* Ambient Pastel Glows (Sky Blue + Lime + Lavender) */}
      <div className="ks-auth-ambient" aria-hidden="true">
        <div className="ks-auth-glow-sky" />
        <div className="ks-auth-glow-lime" />
        <div className="ks-auth-glow-lavender" />
      </div>

      <main className="ks-auth-card">
        {/* Left Showcase Panel */}
        <AuthShowcase onPreviewOutlet={() => router.push("/dashboard")} />

        {/* Right Form Panel */}
        <section id="auth-form-main" className="ks-auth-right" tabIndex={-1} aria-label="Formulir masuk dan daftar">
          {/* Segmented Tab Switcher */}
          <div className="ks-auth-tabs" role="tablist" aria-label="Pilih mode autentikasi">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className="ks-auth-tab"
              onClick={() => switchMode("login")}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className="ks-auth-tab"
              onClick={() => switchMode("register")}
            >
              Daftar Outlet
            </button>
          </div>

          <div style={{ marginBottom: "18px" }}>
            <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ks-primary-foreground)" }}>
              {mode === "login" ? "Masuk ke Workspace" : "Buat Workspace Outlet Baru"}
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--ks-muted)" }}>
              {mode === "login"
                ? "Pantau stok harian, mutasi gudang, dan margin kedai Anda. Sesi aman berbasis cookie HttpOnly."
                : "Mulai gratis untuk 1 outlet aktif—atur bahan baku, resep bertingkat, dan HPP dalam hitungan menit."}
            </p>
          </div>

          {error ? (
            <div style={{ marginBottom: "14px" }}>
              <AlertBanner tone="danger">{error}</AlertBanner>
            </div>
          ) : null}

          {notice ? (
            <div style={{ marginBottom: "14px" }}>
              <AlertBanner tone="success">{notice}</AlertBanner>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {mode === "register" ? (
              <div className="ks-auth-grid-2">
                <div className="ks-field">
                  <label htmlFor="org-name" className="ks-label" style={{ fontSize: "12px" }}>
                    Nama Bisnis / Organisasi
                  </label>
                  <input
                    id="org-name"
                    type="text"
                    required
                    className="ks-auth-input"
                    placeholder="Kopi Kala Kemang"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                  />
                </div>
                <div className="ks-field">
                  <label htmlFor="outlet-name" className="ks-label" style={{ fontSize: "12px" }}>
                    Nama Outlet Utama
                  </label>
                  <input
                    id="outlet-name"
                    type="text"
                    required
                    className="ks-auth-input"
                    placeholder="Outlet Flagship"
                    value={outletName}
                    onChange={(e) => setOutletName(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            <div className="ks-field">
              <label htmlFor="email" className="ks-label" style={{ fontSize: "12px" }}>
                Email Bisnis
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                className="ks-auth-input"
                placeholder="owner@kopikala.demo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="ks-field">
              <label htmlFor="password" className="ks-label" style={{ fontSize: "12px" }}>
                Kata Sandi
              </label>
              <div className="ks-auth-pw-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={10}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="ks-auth-input"
                  style={{ paddingRight: "42px" }}
                  placeholder="Minimal 10 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="ks-auth-pw-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPassword ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
              <span className="ks-helper">Minimal 10 karakter untuk keamanan akun bisnis.</span>
            </div>

            {mode === "login" ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <span className="ks-helper" style={{ margin: 0 }}>
                  Cookie sesi HttpOnly · SameSite=Lax
                </span>
                <button
                  type="button"
                  disabled={recoveryBusy}
                  onClick={() => void handleForgotPassword()}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "var(--ks-primary-strong)",
                    textDecoration: "underline",
                    textUnderlineOffset: "3px",
                    cursor: "pointer",
                  }}
                >
                  {recoveryBusy ? "Mengirim..." : "Lupa kata sandi?"}
                </button>
              </div>
            ) : null}

            <button type="submit" className="ks-auth-submit" disabled={busy}>
              <span>
                {busy
                  ? "Memproses sesi..."
                  : mode === "login"
                    ? "Masuk ke Dashboard →"
                    : "Buat Akun & Setup Outlet →"}
              </span>
            </button>
          </form>

          <div className="ks-auth-divider">
            <span>atau coba cepat</span>
          </div>

          <button type="button" className="ks-auth-secondary-btn" onClick={handleFillDemoCredentials}>
            <span
              aria-hidden="true"
              style={{
                width: 10,
                height: 10,
                borderRadius: 9999,
                backgroundColor: "var(--ks-primary)",
                border: "1.5px solid var(--ks-primary-foreground)",
              }}
            />
            <span>Isi Kredensial Demo (Kopi Kala Kemang)</span>
          </button>

          <div className="ks-auth-preview-banner">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--ks-warning-text)" }}>
              <span
                aria-hidden="true"
                style={{ width: 8, height: 8, borderRadius: 9999, backgroundColor: "var(--ks-warning-text)", flexShrink: 0 }}
              />
              <span>Ingin lihat workspace tanpa masuk dulu?</span>
            </div>
            <Link
              href="/dashboard"
              style={{
                fontSize: "12px",
                fontWeight: 800,
                color: "var(--ks-primary-foreground)",
                textDecoration: "underline",
                textUnderlineOffset: "3px",
              }}
            >
              Buka Mode Pratinjau Outlet →
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
