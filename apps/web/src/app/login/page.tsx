"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertBanner } from "../../components/ui-primitives";
import { ApiClientError, apiFetch } from "../../lib/api-client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);

    try {
      if (mode === "register") {
        await apiFetch("/auth/register", {
          method: "POST",
          tenant: null,
          body: { email, password },
        });
        await apiFetch("/auth/login", {
          method: "POST",
          tenant: null,
          body: { email, password },
        });
        setSuccess("Akun berhasil dibuat. Mengarahkan ke setup outlet...");
        router.push("/onboarding");
      } else {
        await apiFetch("/auth/login", {
          method: "POST",
          tenant: null,
          body: { email, password },
        });
        router.push("/dashboard");
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.message} (${err.code})`);
      } else {
        setError("Terjadi gangguan jaringan saat menghubungi server.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        backgroundColor: "var(--ks-surface)",
      }}
    >
      <div className="ks-card" style={{ width: "100%", maxWidth: "420px", display: "flex", flexDirection: "column", gap: "18px" }}>
        <div>
          <Link href="/" style={{ fontSize: "14px", fontWeight: 700, color: "var(--ks-primary-strong)" }}>
            ← KalaStock
          </Link>
          <h1 style={{ margin: "8px 0 4px", fontSize: "24px" }}>
            {mode === "login" ? "Masuk ke Workspace" : "Buat Akun KalaStock"}
          </h1>
          <p className="ks-helper" style={{ margin: 0 }}>
            Sesi aman menggunakan cookie HttpOnly (tanpa penyimpanan token di localStorage).
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px" }} role="tablist" aria-label="Pilih mode autentikasi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`ks-btn ${mode === "login" ? "ks-btn-primary" : "ks-btn-secondary"}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Masuk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`ks-btn ${mode === "register" ? "ks-btn-primary" : "ks-btn-secondary"}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Daftar Baru
          </button>
        </div>

        {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
        {success ? <AlertBanner tone="success">{success}</AlertBanner> : null}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="ks-field">
            <label htmlFor="email" className="ks-label">Email Bisnis</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="ks-input"
              placeholder="owner@kopisenja.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="ks-field">
            <label htmlFor="password" className="ks-label">Kata Sandi</label>
            <input
              id="password"
              type="password"
              required
              minLength={10}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="ks-input"
              placeholder="Minimal 10 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <span className="ks-helper">Minimal 10 karakter untuk keamanan akun bisnis.</span>
          </div>

          <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
            {busy ? "Memproses..." : mode === "login" ? "Masuk ke Dashboard" : "Daftar & Lanjut Setup Outlet"}
          </button>
        </form>
      </div>
    </main>
  );
}
