import { PrismaService } from "../../database/prisma.service";
export declare const JOB_STATUS: {
    readonly PENDING: "PENDING";
    readonly RUNNING: "RUNNING";
    readonly COMPLETED: "COMPLETED";
    readonly DEAD_LETTER: "DEAD_LETTER";
};
export interface EnqueueJobInput {
    readonly outletId?: bigint | null;
    readonly jobType: string;
    readonly dedupeKey: string;
    readonly payload: Record<string, unknown>;
    readonly nextAttemptAt?: Date;
}
export interface PersistentJobView {
    readonly id: string;
    readonly organizationId: string;
    readonly outletId: string | null;
    readonly jobType: string;
    readonly dedupeKey: string;
    readonly payload: Record<string, unknown>;
    readonly status: string;
    readonly attemptCount: number;
    readonly nextAttemptAt: string;
    readonly leaseOwner: string | null;
    readonly leaseExpiresAt: string | null;
}
/**
 * Tenant-isolated Persistent PostgreSQL Job Outbox using `FOR UPDATE SKIP LOCKED`
 * and lease expiration recovery (SDD §9, T30, T31, T42).
 */
export declare class JobsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    /**
     * Idempotently enqueues a job under `(organization_id, dedupe_key)` uniqueness.
     * Duplicate timers / retries with the same `dedupeKey` return the existing job with `created: false`.
     */
    enqueueJob(organizationId: bigint, input: EnqueueJobInput): Promise<{
        readonly created: boolean;
        readonly job: PersistentJobView;
    }>;
    /**
     * Atomically claims one eligible job (`PENDING` due now OR `RUNNING` with expired lease)
     * using PostgreSQL `FOR UPDATE SKIP LOCKED` inside fail-closed tenant RLS context (T30, T42).
     */
    claimNextJob(organizationId: bigint, workerId: string, now?: Date, leaseDurationMs?: number, jobType?: string): Promise<PersistentJobView | null>;
    /**
     * Marks a claimed job COMPLETED (only if still owned by `workerId`).
     */
    completeJob(organizationId: bigint, jobId: bigint, workerId: string): Promise<PersistentJobView>;
    /**
     * Records a job failure with bounded exponential backoff or DEAD_LETTER termination (T31),
     * redacting any tokens/secrets from stored error metadata (T42).
     */
    failJob(organizationId: bigint, jobId: bigint, workerId: string, rawErrorMessage: string, now?: Date, maxAttempts?: number, baseDelayMs?: number): Promise<PersistentJobView>;
}
//# sourceMappingURL=jobs.service.d.ts.map