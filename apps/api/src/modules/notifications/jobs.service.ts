import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  computeRetryBackoffDecision,
  DEFAULT_JOB_BASE_DELAY_MS,
  DEFAULT_MAX_JOB_ATTEMPTS,
  redactSensitiveError,
} from "./notifications.helpers";

export const JOB_STATUS = {
  PENDING: "PENDING",
  RUNNING: "RUNNING",
  COMPLETED: "COMPLETED",
  DEAD_LETTER: "DEAD_LETTER",
} as const;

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

interface RawClaimedJobRow {
  readonly id: bigint;
  readonly organization_id: bigint;
  readonly outlet_id: bigint | null;
  readonly job_type: string;
  readonly dedupe_key: string;
  readonly payload: unknown;
  readonly status: string;
  readonly attempt_count: number;
  readonly next_attempt_at: Date;
  readonly lease_owner: string | null;
  readonly lease_expires_at: Date | null;
}

function toJobView(row: {
  id: bigint;
  organizationId: bigint;
  outletId: bigint | null;
  jobType: string;
  dedupeKey: string;
  payload: unknown;
  status: string;
  attemptCount: number;
  nextAttemptAt: Date;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
}): PersistentJobView {
  return {
    id: row.id.toString(),
    organizationId: row.organizationId.toString(),
    outletId: row.outletId ? row.outletId.toString() : null,
    jobType: row.jobType,
    dedupeKey: row.dedupeKey,
    payload:
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    status: row.status,
    attemptCount: row.attemptCount,
    nextAttemptAt: row.nextAttemptAt.toISOString(),
    leaseOwner: row.leaseOwner,
    leaseExpiresAt: row.leaseExpiresAt ? row.leaseExpiresAt.toISOString() : null,
  };
}

/**
 * Tenant-isolated Persistent PostgreSQL Job Outbox using `FOR UPDATE SKIP LOCKED`
 * and lease expiration recovery (SDD §9, T30, T31, T42).
 */
@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Idempotently enqueues a job under `(organization_id, dedupe_key)` uniqueness.
   * Duplicate timers / retries with the same `dedupeKey` return the existing job with `created: false`.
   */
  async enqueueJob(
    organizationId: bigint,
    input: EnqueueJobInput,
  ): Promise<{ readonly created: boolean; readonly job: PersistentJobView }> {
    const nextAttemptAt = input.nextAttemptAt ?? new Date();
    const payloadJson = JSON.stringify(input.payload);

    return withTenantContext(this.prisma, organizationId, async (tx) => {
      const inserted = await tx.$queryRaw<Array<{ id: bigint }>>`
        INSERT INTO jobs (
          organization_id,
          outlet_id,
          job_type,
          dedupe_key,
          payload,
          status,
          attempt_count,
          next_attempt_at
        )
        VALUES (
          ${organizationId},
          ${input.outletId ?? null},
          ${input.jobType},
          ${input.dedupeKey},
          ${payloadJson}::jsonb,
          ${JOB_STATUS.PENDING},
          0,
          ${nextAttemptAt}
        )
        ON CONFLICT (organization_id, dedupe_key) DO NOTHING
        RETURNING id
      `;

      const row = await tx.job.findUniqueOrThrow({
        where: {
          organizationId_dedupeKey: {
            organizationId,
            dedupeKey: input.dedupeKey,
          },
        },
      });

      return {
        created: inserted.length > 0,
        job: toJobView(row),
      };
    });
  }

  /**
   * Atomically claims one eligible job (`PENDING` due now OR `RUNNING` with expired lease)
   * using PostgreSQL `FOR UPDATE SKIP LOCKED` inside fail-closed tenant RLS context (T30, T42).
   */
  async claimNextJob(
    organizationId: bigint,
    workerId: string,
    now: Date = new Date(),
    leaseDurationMs: number = 60_000,
    jobType?: string,
  ): Promise<PersistentJobView | null> {
    const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

    return withTenantContext(this.prisma, organizationId, async (tx) => {
      const typeClause = jobType ? Prisma.sql`AND job_type = ${jobType}` : Prisma.empty;

      const claimed = await tx.$queryRaw<RawClaimedJobRow[]>`
        WITH candidate AS (
          SELECT id
          FROM jobs
          WHERE organization_id = ${organizationId}
            ${typeClause}
            AND (
              (status = ${JOB_STATUS.PENDING} AND next_attempt_at <= ${now})
              OR (status = ${JOB_STATUS.RUNNING} AND lease_expires_at <= ${now})
            )
          ORDER BY next_attempt_at ASC, id ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE jobs j
        SET
          status = ${JOB_STATUS.RUNNING},
          lease_owner = ${workerId},
          lease_expires_at = ${leaseExpiresAt},
          attempt_count = j.attempt_count + 1
        FROM candidate
        WHERE j.id = candidate.id
        RETURNING
          j.id,
          j.organization_id,
          j.outlet_id,
          j.job_type,
          j.dedupe_key,
          j.payload,
          j.status,
          j.attempt_count,
          j.next_attempt_at,
          j.lease_owner,
          j.lease_expires_at
      `;

      const row = claimed[0];
      if (!row) {
        return null;
      }

      return toJobView({
        id: row.id,
        organizationId: row.organization_id,
        outletId: row.outlet_id,
        jobType: row.job_type,
        dedupeKey: row.dedupe_key,
        payload: row.payload,
        status: row.status,
        attemptCount: row.attempt_count,
        nextAttemptAt: row.next_attempt_at,
        leaseOwner: row.lease_owner,
        leaseExpiresAt: row.lease_expires_at,
      });
    });
  }

  /**
   * Marks a claimed job COMPLETED (only if still owned by `workerId`).
   */
  async completeJob(
    organizationId: bigint,
    jobId: bigint,
    workerId: string,
  ): Promise<PersistentJobView> {
    return withTenantContext(this.prisma, organizationId, async (tx) => {
      const updated = await tx.job.updateMany({
        where: {
          id: jobId,
          status: JOB_STATUS.RUNNING,
          leaseOwner: workerId,
        },
        data: {
          status: JOB_STATUS.COMPLETED,
          leaseOwner: null,
          leaseExpiresAt: null,
        },
      });
      if (updated.count !== 1) {
        throw new Error(`Job ${jobId.toString()} lease lost or not owned by ${workerId}.`);
      }

      const row = await tx.job.findUniqueOrThrow({ where: { id: jobId } });
      return toJobView(row);
    });
  }

  /**
   * Records a job failure with bounded exponential backoff or DEAD_LETTER termination (T31),
   * redacting any tokens/secrets from stored error metadata (T42).
   */
  async failJob(
    organizationId: bigint,
    jobId: bigint,
    workerId: string,
    rawErrorMessage: string,
    now: Date = new Date(),
    maxAttempts: number = DEFAULT_MAX_JOB_ATTEMPTS,
    baseDelayMs: number = DEFAULT_JOB_BASE_DELAY_MS,
  ): Promise<PersistentJobView> {
    const safeError = redactSensitiveError(rawErrorMessage);

    return withTenantContext(this.prisma, organizationId, async (tx) => {
      const current = await tx.job.findUniqueOrThrow({ where: { id: jobId } });
      if (current.status !== JOB_STATUS.RUNNING || current.leaseOwner !== workerId) {
        throw new Error(`Job ${jobId.toString()} lease lost or not owned by ${workerId}.`);
      }

      const decision = computeRetryBackoffDecision(
        current.attemptCount,
        maxAttempts,
        now,
        baseDelayMs,
      );

      const prevPayload =
        current.payload && typeof current.payload === "object" && !Array.isArray(current.payload)
          ? (current.payload as Record<string, unknown>)
          : {};

      const updated = await tx.job.update({
        where: { id: jobId },
        data: {
          status: decision.nextStatus,
          nextAttemptAt: decision.nextAttemptAt ?? now,
          leaseOwner: null,
          leaseExpiresAt: null,
          payload: {
            ...prevPayload,
            lastError: safeError,
          } as Prisma.InputJsonValue,
        },
      });

      return toJobView(updated);
    });
  }
}
