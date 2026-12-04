import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const HASH_ALGORITHM = "scrypt" as const;
export const SCRYPT_COST = 16384; // N = 2^14 (CPU/memory cost)
export const SCRYPT_BLOCK_SIZE = 8; // r
export const SCRYPT_PARALLELIZATION = 1; // p
export const SCRYPT_KEY_LENGTH = 64; // 64 bytes = 512 bits
export const SALT_BYTES = 16; // 128-bit random salt
export const OPAQUE_TOKEN_BYTES = 32; // 256-bit cryptographically random session/reset token

/**
 * Promisified wrapper around Node.js built-in `crypto.scrypt` with explicit cost parameters.
 */
function deriveScryptKey(
  password: string,
  salt: Buffer,
  keyLength: number,
  cost: number,
  blockSize: number,
  parallelization: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N: cost, r: blockSize, p: parallelization },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

/**
 * Generates a cryptographically strong opaque random token (URL-safe base64).
 * Never store this raw value in PostgreSQL; store `hashToken(rawToken)` instead.
 */
export function generateOpaqueToken(byteLength: number = OPAQUE_TOKEN_BYTES): string {
  return randomBytes(byteLength).toString("base64url");
}

/**
 * Hashes an opaque session or recovery token using SHA-256 hex digest.
 * Suitable for high-entropy random tokens (never use SHA-256 directly for user passwords).
 */
export function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/**
 * Hashes a user password with a fresh random 16-byte salt using scrypt.
 * Encoded format: `scrypt$<N>$<r>$<p>$<saltHex>$<derivedKeyHex>`
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derivedKey = await deriveScryptKey(
    plainPassword,
    salt,
    SCRYPT_KEY_LENGTH,
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELIZATION,
  );

  return [
    HASH_ALGORITHM,
    String(SCRYPT_COST),
    String(SCRYPT_BLOCK_SIZE),
    String(SCRYPT_PARALLELIZATION),
    salt.toString("hex"),
    derivedKey.toString("hex"),
  ].join("$");
}



export async function verifyPassword(
  plainPassword: string,
  storedHash: string,
): Promise<boolean> {

  // Step 1: Split stored hash
  const parts = storedHash.split("$");

  // Step 2: Validate number of segments
  if (parts.length !== 6) {
    return false;
  }

  // Step 3: Destructure the array
  const [
    algorithm,
    costStr,
    blockSizeStr,
    parallelStr,
    saltHex,
    expectedKeyHex,
  ] = parts;

  // Step 4: Validate required parameters
  if (
    algorithm !== HASH_ALGORITHM ||
    !costStr ||
    !blockSizeStr ||
    !parallelStr ||
    !saltHex ||
    !expectedKeyHex
  ) {
    return false;
  }

  // Step 5: Convert numeric parameters
  const cost = Number(costStr);
  const blockSize = Number(blockSizeStr);
  const parallelization = Number(parallelStr);

  // Step 6: Validate numeric parameters
  if (
    !Number.isInteger(cost) ||
    cost <= 0 ||
    !Number.isInteger(blockSize) ||
    blockSize <= 0 ||
    !Number.isInteger(parallelization) ||
    parallelization <= 0
  ) {
    return false;
  }

  // Step 7: Validate hexadecimal format
  const hexPattern = /^[0-9a-f]+$/i;

  if (
    saltHex.length % 2 !== 0 ||
    expectedKeyHex.length % 2 !== 0 ||
    !hexPattern.test(saltHex) ||
    !hexPattern.test(expectedKeyHex)
  ) {
    return false;
  }

const saltBuf = Buffer.from(saltHex, "hex");
const expectedKeyBuf = Buffer.from(expectedKeyHex, "hex");

  try {
    const derivedBuf = await deriveScryptKey(
      plainPassword,
      saltBuf,
      expectedKeyBuf.length,
      cost,
      blockSize,
      parallelization,
    );

    if (derivedBuf.length !== expectedKeyBuf.length) {
      return false;
    }

    return timingSafeEqual(derivedBuf, expectedKeyBuf);
  } catch {
    return false;
  } 
}


// Export helper untuk dipakai di dalam module yang sama (memastikan deriveScryptKey tidak dianggap unused sebelum latihan selesai)
export { deriveScryptKey, timingSafeEqual };
