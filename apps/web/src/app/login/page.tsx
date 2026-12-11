"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthShowcase } from "../../components/auth-showcase";
import { ApiClientError, apiFetch, saveTenantSelector } from "../../lib/api-client";

interface UserWorkspaceOption {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly outletId: string;
  readonly outletName: string;
  readonly role: string;
}

interface OnboardingResponse {
  readonly organizationId: string;
  readonly outletId: string;
  readonly role: string;
}

type AuthFieldKey = "organizationName" | "outletName" | "email" | "password";
type AuthFieldErrors = Partial<Record<AuthFieldKey, string>>;

interface FeedbackBannerState {
  readonly tone: "danger" | "success";
  readonly title: string;
  readonly message: string;
}

const DEMO_OWNER_EMAIL = "owner@kopikala.demo";
const DEMO_OWNER_PASSWORD = "DemoPassword123!";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function resolveSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/dashboard";
  if (!rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.startsWith("/login")) {
    return "/dashboard";
  }
  return rawNext;
}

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
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [nextPath, setNextPath] = useState<string>("/dashboard");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(resolveSafeNextPath(params.get("next")));
    const reason = params.get("reason");
    if (reason === "auth_required") {
      setFeedback({
        tone: "success",
        title: "Autentikasi Diperlukan",
        message: "Silakan masuk terlebih dahulu untuk mengakses halaman workspace KalaStock.",
      });
    } else if (reason === "session_expired") {
      setFeedback({
        tone: "danger",
        title: "Sesi Berakhir",
        message: "Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.",
      });
    }
  }, []);

  function clearFieldError(field: AuthFieldKey) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setFieldErrors({});
    setFeedback(null);
  }

  function handleFillDemoCredentials() {
    setMode("login");
    setEmail(DEMO_OWNER_EMAIL);
    setPassword(DEMO_OWNER_PASSWORD);
    setFieldErrors({});
    setFeedback({
      tone: "success",
      title: "Kredensial Demo Siap",
      message: "Akun demo lokal (Kopi Kala Kemang) sudah terisi. Klik Masuk ke Dashboard untuk melanjutkan.",
    });
  }

  function validateForm(): boolean {
    const errors: AuthFieldErrors = {};

    if (mode === "register") {
      if (!organizationName.trim()) {
        errors.organizationName = "Nama bisnis atau organisasi wajib diisi.";
      }
      if (!outletName.trim()) {
        errors.outletName = "Nama outlet utama wajib diisi.";
      }
    }

    const emailTrimmed = email.trim();
    if (!emailTrimmed) {
      errors.email = "Email bisnis wajib diisi.";
    } else if (!EMAIL_PATTERN.test(emailTrimmed)) {
      errors.email = "Format email belum valid (contoh: nama@kedaianda.id).";
    }

    if (!password) {
      errors.password = "Kata sandi wajib diisi.";
    } else if (password.length < 10) {
      errors.password = "Kata sandi minimal 10 karakter untuk keamanan akun bisnis.";
    }

    setFieldErrors(errors);

    const firstKey = (["organizationName", "outletName", "email", "password"] as const).find(
      (k) => Boolean(errors[k]),
    );
    if (firstKey) {
      const idMap: Record<AuthFieldKey, string> = {
        organizationName: "org-name",
        outletName: "outlet-name",
        email: "email",
        password: "password",
      };
      document.getElementById(idMap[firstKey])?.focus();
      return false;
    }

    return true;
  }

  async function handleForgotPassword() {
    setFeedback(null);
    const emailTrimmed = email.trim();
    if (!emailTrimmed || !EMAIL_PATTERN.test(emailTrimmed)) {
      setFieldErrors((prev) => ({
        ...prev,
        email: !emailTrimmed
          ? "Masukkan email bisnis terlebih dahulu untuk reset kata sandi."
          : "Format email belum valid (contoh: nama@kedaianda.id).",
      }));
      document.getElementById("email")?.focus();
      return;
    }

    if (emailTrimmed.toLowerCase().endsWith("@kopikala.demo")) {
      setFeedback({
        tone: "danger",
        title: "Kata Sandi Akun Demo Dikunci",
        message:
          "Akun demo bersama tidak dapat diubah kata sandinya. Fitur Lupa Kata Sandi diperuntukkan bagi akun outlet yang Anda daftarkan sendiri.",
      });
      return;
    }

    setRecoveryBusy(true);
    try {
      const res = await apiFetch<{ message?: string }>("/auth/recovery", {
        method: "POST",
        tenant: null,
        body: { email: emailTrimmed },
      });
      setFeedback({
        tone: "success",
        title: "Permintaan Reset Diproses",
        message:
          res.message ??
          "Jika email terdaftar, tautan pemulihan kata sandi telah diproses oleh sistem.",
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        title: "Gagal Memproses Reset",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Tidak dapat terhubung ke server KalaStock. Coba lagi beberapa saat.",
      });
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!validateForm()) {
      return;
    }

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
          setFeedback({
            tone: "success",
            title: "Workspace Siap Digunakan",
            message: `Outlet "${outletTrimmed}" berhasil dibuat. Membuka Dashboard...`,
          });
          router.push("/dashboard");
        } else {
          setFeedback({
            tone: "success",
            title: "Akun Berhasil Dibuat",
            message: "Mengarahkan ke langkah setup outlet...",
          });
          router.push("/onboarding");
        }
      } else {
        await apiFetch("/auth/login", {
          method: "POST",
          tenant: null,
          body: { email: email.trim(), password },
        });

        const workspaces = await apiFetch<{ items: readonly UserWorkspaceOption[] }>(
          "/organizations/mine",
          { tenant: null },
        );
        const firstWorkspace = workspaces.items[0];
        if (firstWorkspace) {
          saveTenantSelector({
            organizationId: firstWorkspace.organizationId,
            outletId: firstWorkspace.outletId,
          });
          router.push(nextPath);
        } else {
          router.push("/onboarding");
        }
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFeedback({
          tone: "danger",
          title:
            err.code === "SERVICE_UNAVAILABLE"
              ? "Layanan Sedang Tidak Tersedia"
              : mode === "login"
                ? "Gagal Masuk ke Workspace"
                : "Pendaftaran Belum Berhasil",
          message: err.message,
        });
      } else {
        setFeedback({
          tone: "danger",
          title: "Gangguan Jaringan",
          message: "Terjadi gangguan jaringan saat menghubungi server KalaStock.",
        });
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
        <AuthShowcase />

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
                ? "Pantau stok harian, mutasi gudang, dan margin kedai Anda."
                : "Coba demo privat gratis selama 7 hari—data bahan baku, resep bertingkat, dan HPP outlet Anda terisolasi penuh."}
            </p>
          </div>

          {feedback ? (
            <div
              role={feedback.tone === "danger" ? "alert" : "status"}
              className="ks-auth-feedback"
              data-tone={feedback.tone}
            >
              <span className="ks-auth-feedback-icon" aria-hidden="true">
                {feedback.tone === "danger" ? "!" : "✓"}
              </span>
              <div className="ks-auth-feedback-body">
                <strong>{feedback.title}</strong>
                <p>{feedback.message}</p>
              </div>
              <button
                type="button"
                className="ks-auth-feedback-close"
                onClick={() => setFeedback(null)}
                aria-label="Tutup pemberitahuan"
              >
                ✕
              </button>
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit}
            noValidate
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            {mode === "register" ? (
              <div className="ks-auth-grid-2">
                <div className="ks-field">
                  <label htmlFor="org-name" className="ks-label" style={{ fontSize: "12px" }}>
                    Nama Bisnis / Organisasi
                  </label>
                  <input
                    id="org-name"
                    type="text"
                    className="ks-auth-input"
                    placeholder="Kopi Kala Senja"
                    aria-invalid={Boolean(fieldErrors.organizationName)}
                    aria-describedby={fieldErrors.organizationName ? "org-name-error" : undefined}
                    value={organizationName}
                    onChange={(e) => {
                      setOrganizationName(e.target.value);
                      clearFieldError("organizationName");
                    }}
                  />
                  {fieldErrors.organizationName ? (
                    <span id="org-name-error" role="alert" className="ks-auth-field-error">
                      <span className="ks-auth-field-error-dot" aria-hidden="true">!</span>
                      <span>{fieldErrors.organizationName}</span>
                    </span>
                  ) : null}
                </div>
                <div className="ks-field">
                  <label htmlFor="outlet-name" className="ks-label" style={{ fontSize: "12px" }}>
                    Nama Outlet Utama
                  </label>
                  <input
                    id="outlet-name"
                    type="text"
                    className="ks-auth-input"
                    placeholder="Outlet Flagship"
                    aria-invalid={Boolean(fieldErrors.outletName)}
                    aria-describedby={fieldErrors.outletName ? "outlet-name-error" : undefined}
                    value={outletName}
                    onChange={(e) => {
                      setOutletName(e.target.value);
                      clearFieldError("outletName");
                    }}
                  />
                  {fieldErrors.outletName ? (
                    <span id="outlet-name-error" role="alert" className="ks-auth-field-error">
                      <span className="ks-auth-field-error-dot" aria-hidden="true">!</span>
                      <span>{fieldErrors.outletName}</span>
                    </span>
                  ) : null}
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
                autoComplete="email"
                className="ks-auth-input"
                placeholder="nama@kedaianda.id"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
              />
              {fieldErrors.email ? (
                <span id="email-error" role="alert" className="ks-auth-field-error">
                  <span className="ks-auth-field-error-dot" aria-hidden="true">!</span>
                  <span>{fieldErrors.email}</span>
                </span>
              ) : null}
            </div>

            <div className="ks-field">
              <label htmlFor="password" className="ks-label" style={{ fontSize: "12px" }}>
                Kata Sandi
              </label>
              <div className="ks-auth-pw-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="ks-auth-input"
                  style={{ paddingRight: "42px" }}
                  placeholder="Minimal 10 karakter"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "password-error" : "password-helper"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError("password");
                  }}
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
              {fieldErrors.password ? (
                <span id="password-error" role="alert" className="ks-auth-field-error">
                  <span className="ks-auth-field-error-dot" aria-hidden="true">!</span>
                  <span>{fieldErrors.password}</span>
                </span>
              ) : (
                <span id="password-helper" className="ks-helper">
                  Minimal 10 karakter untuk keamanan akun bisnis.
                </span>
              )}
            </div>

            {mode === "login" ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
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
        </section>
      </main>
    </div>
  );
}
