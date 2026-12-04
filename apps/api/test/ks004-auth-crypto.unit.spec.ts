import { loginRequestSchema, registerRequestSchema } from "@kalastock/contracts";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "../src/modules/auth/auth-crypto";

describe("KS-004 Unit 1: Auth Contracts & Crypto/Token Primitives", () => {
  it("normalizes email (trim + lowercase) and enforces password bounds in auth contracts", () => {
    const parsed = registerRequestSchema.parse({
      email: "  Owner@KalaStock.ID  ",
      password: "StrongPassword123!",
    });

    expect(parsed.email).toBe("owner@kalastock.id");
    expect(
      registerRequestSchema.safeParse({ email: "owner@kalastock.id", password: "short" }).success,
    ).toBe(false);
    expect(
      loginRequestSchema.safeParse({ email: "owner@kalastock.id", password: "" }).success,
    ).toBe(false);
  });

  it("generates unique high-entropy opaque tokens and deterministic SHA-256 hashes", () => {
    const tokenA = generateOpaqueToken();
    const tokenB = generateOpaqueToken();

    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(tokenA)).toBe(hashToken(tokenA));
    expect(hashToken(tokenA)).toHaveLength(64);
    expect(hashToken(tokenA)).not.toBe(tokenA);
  });

  it("hashes passwords with unique random salts (same password yields different hashes)", async () => {
    const hash1 = await hashPassword("KopiSusu2026!");
    const hash2 = await hashPassword("KopiSusu2026!");

    expect(hash1).not.toBe(hash2);
    expect(hash1.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(hash1.split("$")).toHaveLength(6);
  });

  it("verifies matching password as true and wrong password as false", async () => {
    const storedHash = await hashPassword("KopiSusu2026!");

    await expect(verifyPassword("KopiSusu2026!", storedHash)).resolves.toBe(true);
    await expect(verifyPassword("SalahPassword!", storedHash)).resolves.toBe(false);
  });

  it("returns false (without throwing) on malformed, tampered, or wrong-algorithm storedHash", async () => {
    const validHash = await hashPassword("KopiSusu2026!");
    const parts = validHash.split("$");
    const tamperedKeyHash = `${parts.slice(0, 5).join("$")}$${"00".repeat(64)}`;

    await expect(verifyPassword("KopiSusu2026!", tamperedKeyHash)).resolves.toBe(false);
    await expect(verifyPassword("KopiSusu2026!", "")).resolves.toBe(false);
    await expect(verifyPassword("KopiSusu2026!", "bcrypt$10$abc$def$12$34")).resolves.toBe(false);
    await expect(verifyPassword("KopiSusu2026!", "scrypt$notanumber$8$1$aa$bb")).resolves.toBe(false);
    await expect(verifyPassword("KopiSusu2026!", "scrypt$16384$8$1$zzzz$aaaa")).resolves.toBe(false);
  });
});
