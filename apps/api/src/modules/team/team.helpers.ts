import { ERROR_CODES } from "@kalastock/contracts";
import { ORG_ROLES } from "../../common/auth/permissions";
import { DomainException } from "../../common/errors/domain.exception";

export const SENSITIVE_AUDIT_KEY_PATTERN =
  /password|token|secret|authorization|cookie|apikey|api_key/i;

export const REDACTED_AUDIT_VALUE = "[REDACTED]";

/**
 * Protects against removing or demoting the sole active OWNER of an organization (SDD §4).
 */
export function assertLastOwnerProtected(params: {
  readonly currentRole: string;
  readonly currentStatus: string;
  readonly nextRole: string;
  readonly nextStatus: string;
  readonly activeOwnerCount: number;
}): void {
  const wasActiveOwner =
    params.currentRole === ORG_ROLES.OWNER && params.currentStatus === "ACTIVE";
  const remainsActiveOwner =
    params.nextRole === ORG_ROLES.OWNER && params.nextStatus === "ACTIVE";

  if (wasActiveOwner && !remainsActiveOwner && params.activeOwnerCount <= 1) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Organisasi harus memiliki minimal satu OWNER aktif; owner terakhir tidak dapat diturunkan atau dinonaktifkan.",
      { activeOwnerCount: params.activeOwnerCount },
      422,
    );
  }
}

export function redactAuditValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactAuditValue(item));
  }

  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = SENSITIVE_AUDIT_KEY_PATTERN.test(key)
        ? REDACTED_AUDIT_VALUE
        : redactAuditValue(entry);
    }
    return result;
  }

  return value;
}

export function redactAuditState(raw: unknown): Record<string, unknown> | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const redacted = redactAuditValue(raw);
  if (redacted && typeof redacted === "object" && !Array.isArray(redacted)) {
    return redacted as Record<string, unknown>;
  }
  return { value: redacted };
}
