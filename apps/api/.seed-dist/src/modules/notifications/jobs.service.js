"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobsService = exports.JOB_STATUS = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const notifications_helpers_1 = require("./notifications.helpers");
exports.JOB_STATUS = {
    PENDING: "PENDING",
    RUNNING: "RUNNING",
    COMPLETED: "COMPLETED",
    DEAD_LETTER: "DEAD_LETTER",
};
function toJobView(row) {
    return {
        id: row.id.toString(),
        organizationId: row.organizationId.toString(),
        outletId: row.outletId ? row.outletId.toString() : null,
        jobType: row.jobType,
        dedupeKey: row.dedupeKey,
        payload: row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
            ? row.payload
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
let JobsService = class JobsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Idempotently enqueues a job under `(organization_id, dedupe_key)` uniqueness.
     * Duplicate timers / retries with the same `dedupeKey` return the existing job with `created: false`.
     */
    async enqueueJob(organizationId, input) {
        const nextAttemptAt = input.nextAttemptAt ?? new Date();
        const payloadJson = JSON.stringify(input.payload);
        return (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, async (tx) => {
            const inserted = await tx.$queryRaw `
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
          ${exports.JOB_STATUS.PENDING},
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
    async claimNextJob(organizationId, workerId, now = new Date(), leaseDurationMs = 60_000, jobType) {
        const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);
        return (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, async (tx) => {
            const typeClause = jobType ? client_1.Prisma.sql `AND job_type = ${jobType}` : client_1.Prisma.empty;
            const claimed = await tx.$queryRaw `
        WITH candidate AS (
          SELECT id
          FROM jobs
          WHERE organization_id = ${organizationId}
            ${typeClause}
            AND (
              (status = ${exports.JOB_STATUS.PENDING} AND next_attempt_at <= ${now})
              OR (status = ${exports.JOB_STATUS.RUNNING} AND lease_expires_at <= ${now})
            )
          ORDER BY next_attempt_at ASC, id ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE jobs j
        SET
          status = ${exports.JOB_STATUS.RUNNING},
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
    async completeJob(organizationId, jobId, workerId) {
        return (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, async (tx) => {
            const updated = await tx.job.updateMany({
                where: {
                    id: jobId,
                    status: exports.JOB_STATUS.RUNNING,
                    leaseOwner: workerId,
                },
                data: {
                    status: exports.JOB_STATUS.COMPLETED,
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
    async failJob(organizationId, jobId, workerId, rawErrorMessage, now = new Date(), maxAttempts = notifications_helpers_1.DEFAULT_MAX_JOB_ATTEMPTS, baseDelayMs = notifications_helpers_1.DEFAULT_JOB_BASE_DELAY_MS) {
        const safeError = (0, notifications_helpers_1.redactSensitiveError)(rawErrorMessage);
        return (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, async (tx) => {
            const current = await tx.job.findUniqueOrThrow({ where: { id: jobId } });
            if (current.status !== exports.JOB_STATUS.RUNNING || current.leaseOwner !== workerId) {
                throw new Error(`Job ${jobId.toString()} lease lost or not owned by ${workerId}.`);
            }
            const decision = (0, notifications_helpers_1.computeRetryBackoffDecision)(current.attemptCount, maxAttempts, now, baseDelayMs);
            const prevPayload = current.payload && typeof current.payload === "object" && !Array.isArray(current.payload)
                ? current.payload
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
                    },
                },
            });
            return toJobView(updated);
        });
    }
};
exports.JobsService = JobsService;
exports.JobsService = JobsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], JobsService);
//# sourceMappingURL=jobs.service.js.map