import { designTokens } from "@kalastock/ui";

export default function HomePage() {
  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        backgroundColor: designTokens.colors.surface,
        color: designTokens.colors.text,
        minHeight: "100vh",
        padding: "2rem",
      }}
    >
      <h1 style={{ color: designTokens.colors.primary, marginBottom: "0.5rem" }}>
        KalaStock
      </h1>
      <p style={{ color: designTokens.colors.muted }}>
        Know your stock. Control your costs. Grow your business.
      </p>
    </main>
  );
}
