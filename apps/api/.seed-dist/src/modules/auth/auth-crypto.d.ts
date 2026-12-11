import { timingSafeEqual } from "node:crypto";
export declare const HASH_ALGORITHM: "scrypt";
export declare const SCRYPT_COST = 16384;
export declare const SCRYPT_BLOCK_SIZE = 8;
export declare const SCRYPT_PARALLELIZATION = 1;
export declare const SCRYPT_KEY_LENGTH = 64;
export declare const SALT_BYTES = 16;
export declare const OPAQUE_TOKEN_BYTES = 32;
/**
 * Promisified wrapper around Node.js built-in `crypto.scrypt` with explicit cost parameters.
 */
declare function deriveScryptKey(password: string, salt: Buffer, keyLength: number, cost: number, blockSize: number, parallelization: number): Promise<Buffer>;
/**
 * Generates a cryptographically strong opaque random token (URL-safe base64).
 * Never store this raw value in PostgreSQL; store `hashToken(rawToken)` instead.
 */
export declare function generateOpaqueToken(byteLength?: number): string;
/**
 * Hashes an opaque session or recovery token using SHA-256 hex digest.
 * Suitable for high-entropy random tokens (never use SHA-256 directly for user passwords).
 */
export declare function hashToken(rawToken: string): string;
/**
 * Hashes a user password with a fresh random 16-byte salt using scrypt.
 * Encoded format: `scrypt$<N>$<r>$<p>$<saltHex>$<derivedKeyHex>`
 */
export declare function hashPassword(plainPassword: string): Promise<string>;
export declare function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean>;
export { deriveScryptKey, timingSafeEqual };
//# sourceMappingURL=auth-crypto.d.ts.map