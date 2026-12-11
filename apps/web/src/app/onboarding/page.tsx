"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertBanner, FieldError } from "../../components/ui-primitives";
import { ApiClientError, apiFetch, saveTenantSelector } from "../../lib/api-client";

interface OnboardingResponse {
  readonly organizationId: string;
  readonly outletId: string;
  readonly role: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [outletName, setOutletName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Jakarta");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "outletName", string | undefined>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errors: Partial<Record<"name" | "outletName", string | undefined>> = {};
    if (name.trim().length < 2) errors.name = "Nama bisnis minimal 2 karakter.";
    if (outletName.trim().length < 2) errors.outletName = "Nama outlet utama minimal 2 karakter.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      const res = await apiFetch<OnboardingResponse>("/organizations", {
        method: "POST",
        tenant: null,
        body: { name: name.trim(), outletName: outletName.trim(), timezone, currency: "IDR" },
      });
      saveTenantSelector({ organizationId: res.organizationId, outletId: res.outletId });
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.message} (${err.code})`);
      } else {
        setError("Gagal membuat organisasi dan outlet.");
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
      <div className="ks-card" style={{ width: "100%", maxWidth: "480px", display: "flex", flexDirection: "column", gap: "18px" }}>
        <div>
          <span className="ks-badge" data-tone="info">Langkah 1 · Onboarding</span>
          <h1 style={{ margin: "8px 0 4px", fontSize: "24px" }}>Setup Bisnis &amp; Outlet Aktif</h1>
          <p className="ks-helper" style={{ margin: 0 }}>
            KalaStock V1 mendukung 1 outlet aktif per organisasi dengan isolasi tenant RLS penuh.
          </p>
        </div>

        {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

        <form onSubmit={handleSubmit} noValidate style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="ks-field">
            <label htmlFor="org-name" className="ks-label">Nama Bisnis / Brand</label>
            <input
              id="org-name"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.name)}
              placeholder="Contoh: Kopi Senja Roastery"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
            />
            <FieldError message={fieldErrors.name} />
          </div>

          <div className="ks-field">
            <label htmlFor="outlet-name" className="ks-label">Nama Outlet Utama</label>
            <input
              id="outlet-name"
              className="ks-input"
              aria-invalid={Boolean(fieldErrors.outletName)}
              placeholder="Contoh: Outlet Kemang"
              value={outletName}
              onChange={(e) => {
                setOutletName(e.target.value);
                if (fieldErrors.outletName) setFieldErrors((p) => ({ ...p, outletName: undefined }));
              }}
            />
            <FieldError message={fieldErrors.outletName} />
          </div>

          <div className="ks-field">
            <label htmlFor="timezone" className="ks-label">Zona Waktu Outlet</label>
            <select
              id="timezone"
              className="ks-select"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              <option value="Asia/Jakarta">WIB — Asia/Jakarta (UTC+7)</option>
              <option value="Asia/Makassar">WITA — Asia/Makassar (UTC+8)</option>
              <option value="Asia/Jayapura">WIT — Asia/Jayapura (UTC+9)</option>
            </select>
          </div>

          <button type="submit" className="ks-btn ks-btn-primary" disabled={busy}>
            {busy ? "Menyimpan..." : "Buat Workspace & Masuk Dashboard"}
          </button>
        </form>
      </div>
    </main>
  );
}
