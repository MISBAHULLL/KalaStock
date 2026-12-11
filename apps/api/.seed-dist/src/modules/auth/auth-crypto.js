"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.timingSafeEqual = exports.OPAQUE_TOKEN_BYTES = exports.SALT_BYTES = exports.SCRYPT_KEY_LENGTH = exports.SCRYPT_PARALLELIZATION = exports.SCRYPT_BLOCK_SIZE = exports.SCRYPT_COST = exports.HASH_ALGORITHM = void 0;
exports.generateOpaqueToken = generateOpaqueToken;
exports.hashToken = hashToken;
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.deriveScryptKey = deriveScryptKey;
const node_crypto_1 = require("node:crypto");
Object.defineProperty(exports, "timingSafeEqual", { enumerable: true, get: function () { return node_crypto_1.timingSafeEqual; } });
exports.HASH_ALGORITHM = "scrypt";
exports.SCRYPT_COST = 16384; // N = 2^14 (CPU/memory cost)
exports.SCRYPT_BLOCK_SIZE = 8; // r
exports.SCRYPT_PARALLELIZATION = 1; // p
exports.SCRYPT_KEY_LENGTH = 64; // 64 bytes = 512 bits
exports.SALT_BYTES = 16; // 128-bit random salt
exports.OPAQUE_TOKEN_BYTES = 32; // 256-bit cryptographically random session/reset token
/**
 * Promisified wrapper around Node.js built-in `crypto.scrypt` with explicit cost parameters.
 */
function deriveScryptKey(password, salt, keyLength, cost, blockSize, parallelization) {
    return new Promise((resolve, reject) => {
        (0, node_crypto_1.scrypt)(password, salt, keyLength, { N: cost, r: blockSize, p: parallelization }, (err, derivedKey) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(derivedKey);
        });
    });
}
/**
 * Generates a cryptographically strong opaque random token (URL-safe base64).
 * Never store this raw value in PostgreSQL; store `hashToken(rawToken)` instead.
 */
function generateOpaqueToken(byteLength = exports.OPAQUE_TOKEN_BYTES) {
    return (0, node_crypto_1.randomBytes)(byteLength).toString("base64url");
}
/**
 * Hashes an opaque session or recovery token using SHA-256 hex digest.
 * Suitable for high-entropy random tokens (never use SHA-256 directly for user passwords).
 */
function hashToken(rawToken) {
    return (0, node_crypto_1.createHash)("sha256").update(rawToken, "utf8").digest("hex");
}
/**
 * Hashes a user password with a fresh random 16-byte salt using scrypt.
 * Encoded format: `scrypt$<N>$<r>$<p>$<saltHex>$<derivedKeyHex>`
 */
async function hashPassword(plainPassword) {
    const salt = (0, node_crypto_1.randomBytes)(exports.SALT_BYTES);
    const derivedKey = await deriveScryptKey(plainPassword, salt, exports.SCRYPT_KEY_LENGTH, exports.SCRYPT_COST, exports.SCRYPT_BLOCK_SIZE, exports.SCRYPT_PARALLELIZATION);
    return [
        exports.HASH_ALGORITHM,
        String(exports.SCRYPT_COST),
        String(exports.SCRYPT_BLOCK_SIZE),
        String(exports.SCRYPT_PARALLELIZATION),
        salt.toString("hex"),
        derivedKey.toString("hex"),
    ].join("$");
}
async function verifyPassword(plainPassword, storedHash) {
    // Step 1: Split stored hash
    const parts = storedHash.split("$");
    // Step 2: Validate number of segments
    if (parts.length !== 6) {
        return false;
    }
    // Step 3: Destructure the array
    const [algorithm, costStr, blockSizeStr, parallelStr, saltHex, expectedKeyHex,] = parts;
    // Step 4: Validate required parameters
    if (algorithm !== exports.HASH_ALGORITHM ||
        !costStr ||
        !blockSizeStr ||
        !parallelStr ||
        !saltHex ||
        !expectedKeyHex) {
        return false;
    }
    // Step 5: Convert numeric parameters
    const cost = Number(costStr);
    const blockSize = Number(blockSizeStr);
    const parallelization = Number(parallelStr);
    // Step 6: Validate numeric parameters
    if (!Number.isInteger(cost) ||
        cost <= 0 ||
        !Number.isInteger(blockSize) ||
        blockSize <= 0 ||
        !Number.isInteger(parallelization) ||
        parallelization <= 0) {
        return false;
    }
    // Step 7: Validate hexadecimal format
    const hexPattern = /^[0-9a-f]+$/i;
    if (saltHex.length % 2 !== 0 ||
        expectedKeyHex.length % 2 !== 0 ||
        !hexPattern.test(saltHex) ||
        !hexPattern.test(expectedKeyHex)) {
        return false;
    }
    const saltBuf = Buffer.from(saltHex, "hex");
    const expectedKeyBuf = Buffer.from(expectedKeyHex, "hex");
    try {
        const derivedBuf = await deriveScryptKey(plainPassword, saltBuf, expectedKeyBuf.length, cost, blockSize, parallelization);
        if (derivedBuf.length !== expectedKeyBuf.length) {
            return false;
        }
        return (0, node_crypto_1.timingSafeEqual)(derivedBuf, expectedKeyBuf);
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=auth-crypto.js.map