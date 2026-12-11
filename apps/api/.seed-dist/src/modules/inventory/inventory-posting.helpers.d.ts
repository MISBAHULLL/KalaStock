import { ERROR_CODES } from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";
/**
 * Deterministic SHA-256 hash of a posting command payload for idempotency conflict detection (T21).
 */
export declare function computePayloadHash(payload: unknown): string;
export declare function sortUniqueItemIdsForLock(itemIds: readonly bigint[]): bigint[];
export declare function assertIdempotencyPayloadMatch(existingHash: string, incomingHash: string): void;
export { DomainException, ERROR_CODES };
//# sourceMappingURL=inventory-posting.helpers.d.ts.map