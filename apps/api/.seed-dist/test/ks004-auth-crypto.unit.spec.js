"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const auth_crypto_1 = require("../src/modules/auth/auth-crypto");
describe("KS-004 Unit 1: Auth Contracts & Crypto/Token Primitives", () => {
    it("normalizes email (trim + lowercase) and enforces password bounds in auth contracts", () => {
        const parsed = contracts_1.registerRequestSchema.parse({
            email: "  Owner@KalaStock.ID  ",
            password: "StrongPassword123!",
        });
        expect(parsed.email).toBe("owner@kalastock.id");
        expect(contracts_1.registerRequestSchema.safeParse({ email: "owner@kalastock.id", password: "short" }).success).toBe(false);
        expect(contracts_1.loginRequestSchema.safeParse({ email: "owner@kalastock.id", password: "" }).success).toBe(false);
    });
    it("generates unique high-entropy opaque tokens and deterministic SHA-256 hashes", () => {
        const tokenA = (0, auth_crypto_1.generateOpaqueToken)();
        const tokenB = (0, auth_crypto_1.generateOpaqueToken)();
        expect(tokenA).not.toBe(tokenB);
        expect(tokenA.length).toBeGreaterThanOrEqual(40);
        expect((0, auth_crypto_1.hashToken)(tokenA)).toBe((0, auth_crypto_1.hashToken)(tokenA));
        expect((0, auth_crypto_1.hashToken)(tokenA)).toHaveLength(64);
        expect((0, auth_crypto_1.hashToken)(tokenA)).not.toBe(tokenA);
    });
    it("hashes passwords with unique random salts (same password yields different hashes)", async () => {
        const hash1 = await (0, auth_crypto_1.hashPassword)("KopiSusu2026!");
        const hash2 = await (0, auth_crypto_1.hashPassword)("KopiSusu2026!");
        expect(hash1).not.toBe(hash2);
        expect(hash1.startsWith("scrypt$16384$8$1$")).toBe(true);
        expect(hash1.split("$")).toHaveLength(6);
    });
    it("verifies matching password as true and wrong password as false", async () => {
        const storedHash = await (0, auth_crypto_1.hashPassword)("KopiSusu2026!");
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", storedHash)).resolves.toBe(true);
        await expect((0, auth_crypto_1.verifyPassword)("SalahPassword!", storedHash)).resolves.toBe(false);
    });
    it("returns false (without throwing) on malformed, tampered, or wrong-algorithm storedHash", async () => {
        const validHash = await (0, auth_crypto_1.hashPassword)("KopiSusu2026!");
        const parts = validHash.split("$");
        const tamperedKeyHash = `${parts.slice(0, 5).join("$")}$${"00".repeat(64)}`;
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", tamperedKeyHash)).resolves.toBe(false);
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", "")).resolves.toBe(false);
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", "bcrypt$10$abc$def$12$34")).resolves.toBe(false);
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", "scrypt$notanumber$8$1$aa$bb")).resolves.toBe(false);
        await expect((0, auth_crypto_1.verifyPassword)("KopiSusu2026!", "scrypt$16384$8$1$zzzz$aaaa")).resolves.toBe(false);
    });
});
//# sourceMappingURL=ks004-auth-crypto.unit.spec.js.map