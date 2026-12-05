import { createHash } from "node:crypto";
import { ERROR_CODES } from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";

function canonicalize(value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const entry = (value as Record<string, unknown>)[key];
      if (entry !== undefined) {
        sorted[key] = canonicalize(entry);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Deterministic SHA-256 hash of a posting command payload for idempotency conflict detection (T21).
 */
export function computePayloadHash(payload: unknown): string {
  const canonicalJson = JSON.stringify(canonicalize(payload));
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}

export function sortUniqueItemIdsForLock(itemIds: readonly bigint[]): bigint[] {
  return Array.from(new Set(itemIds)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function assertIdempotencyPayloadMatch(
  existingHash: string,
  incomingHash: string,
): void {
  if (existingHash !== incomingHash) {
    throw new DomainException(
      ERROR_CODES.IDEMPOTENCY_CONFLICT,
      "Idempotency-Key sudah digunakan untuk payload berbeda.",
    );
  }
}

export { DomainException, ERROR_CODES };
