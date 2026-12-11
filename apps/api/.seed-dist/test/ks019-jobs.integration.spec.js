"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const jobs_service_1 = require("../src/modules/notifications/jobs.service");
const notifications_helpers_1 = require("../src/modules/notifications/notifications.helpers");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-019 Unit 1: Persistent PostgreSQL Jobs Outbox (FOR UPDATE SKIP LOCKED, Lease Recovery T30, Bounded Retry T31, Timezone T41 & Tenant Isolation/Redaction T42)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const jobsService = new jobs_service_1.JobsService(prismaLike);
    let userAId;
    let userBId;
    let orgAId;
    let outletAId;
    let orgBId;
    let outletBId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const [uA, uB] = await Promise.all([
            migratorPrisma.user.create({
                data: { email: `ks019-a-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
            }),
            migratorPrisma.user.create({
                data: { email: `ks019-b-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
            }),
        ]);
        userAId = uA.id;
        userBId = uB.id;
        const wsA = await orgsService.createOrganization(userAId, {
            name: "Org KS019 A",
            outletName: "Outlet A",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        const wsB = await orgsService.createOrganization(userBId, {
            name: "Org KS019 B",
            outletName: "Outlet B",
            timezone: "Asia/Makassar",
            currency: "IDR",
        });
        orgAId = BigInt(wsA.organizationId);
        outletAId = BigInt(wsA.outletId);
        orgBId = BigInt(wsB.organizationId);
        outletBId = BigInt(wsB.outletId);
    });
    afterAll(async () => {
        for (const orgId of [orgAId, orgBId]) {
            await migratorPrisma.job.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.outletMembership.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.organizationMembership.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.outlet.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.organization.deleteMany({ where: { id: orgId } });
        }
        await migratorPrisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T30: duplicate enqueue deduplicates by dedupeKey, SKIP LOCKED prevents double-claim, and expired lease recovers cleanly", async () => {
        const t0 = new Date("2026-12-07T01:00:00Z");
        const first = await jobsService.enqueueJob(orgAId, {
            outletId: outletAId,
            jobType: "DAILY_DIGEST",
            dedupeKey: "digest:2026-12-07",
            payload: { businessDate: "2026-12-07" },
            nextAttemptAt: t0,
        });
        const duplicate = await jobsService.enqueueJob(orgAId, {
            outletId: outletAId,
            jobType: "DAILY_DIGEST",
            dedupeKey: "digest:2026-12-07",
            payload: { businessDate: "2026-12-07" },
            nextAttemptAt: t0,
        });
        expect(first.created).toBe(true);
        expect(duplicate.created).toBe(false);
        expect(duplicate.job.id).toBe(first.job.id);
        // Worker 1 claims the job with a 60s lease
        const claimed1 = await jobsService.claimNextJob(orgAId, "worker-1", t0, 60_000, "DAILY_DIGEST");
        expect(claimed1?.id).toBe(first.job.id);
        expect(claimed1?.status).toBe(jobs_service_1.JOB_STATUS.RUNNING);
        expect(claimed1?.attemptCount).toBe(1);
        // Worker 2 trying before lease expires gets null (SKIP LOCKED + lease active)
        const claimedWhileActive = await jobsService.claimNextJob(orgAId, "worker-2", new Date(t0.getTime() + 30_000), 60_000, "DAILY_DIGEST");
        expect(claimedWhileActive).toBeNull();
        // Simulate worker-1 crash: after 61s lease expires, worker-2 recovers the job!
        const recovered = await jobsService.claimNextJob(orgAId, "worker-2", new Date(t0.getTime() + 61_000), 60_000, "DAILY_DIGEST");
        expect(recovered?.id).toBe(first.job.id);
        expect(recovered?.leaseOwner).toBe("worker-2");
        expect(recovered?.attemptCount).toBe(2);
        const done = await jobsService.completeJob(orgAId, BigInt(recovered.id), "worker-2");
        expect(done.status).toBe(jobs_service_1.JOB_STATUS.COMPLETED);
    });
    it("T31 & T42: enforces bounded exponential backoff to DEAD_LETTER, redacts bot tokens from errors, and isolates tenant workers", async () => {
        const t0 = new Date("2026-12-07T02:00:00Z");
        const enqueuedB = await jobsService.enqueueJob(orgBId, {
            outletId: outletBId,
            jobType: "TELEGRAM_SEND",
            dedupeKey: "tg:retry-test",
            payload: { notificationId: "999" },
            nextAttemptAt: t0,
        });
        // T42: Worker scoped to Org A MUST NOT see or claim Org B's pending job under RLS!
        const crossTenantClaim = await jobsService.claimNextJob(orgAId, "worker-a", t0, 60_000);
        expect(crossTenantClaim).toBeNull();
        // Attempt 1 fails -> PENDING with 30s backoff + bot token redacted!
        const c1 = await jobsService.claimNextJob(orgBId, "worker-b", t0, 60_000, "TELEGRAM_SEND");
        expect(c1?.attemptCount).toBe(1);
        const f1 = await jobsService.failJob(orgBId, BigInt(enqueuedB.job.id), "worker-b", "HTTP 504 timeout calling https://api.telegram.org/bot123456:ABCdefGHIjklMNO/sendMessage", t0, 3, 30_000);
        expect(f1.status).toBe(jobs_service_1.JOB_STATUS.PENDING);
        expect(new Date(f1.nextAttemptAt).getTime()).toBe(t0.getTime() + 30_000);
        expect(String(f1.payload["lastError"])).toContain("bot[REDACTED]");
        expect(String(f1.payload["lastError"])).not.toContain("123456:ABCdef");
        // Attempt 2 at t0 + 30s fails -> PENDING with 60s backoff
        const t1 = new Date(t0.getTime() + 30_000);
        const c2 = await jobsService.claimNextJob(orgBId, "worker-b", t1, 60_000, "TELEGRAM_SEND");
        expect(c2?.attemptCount).toBe(2);
        const f2 = await jobsService.failJob(orgBId, BigInt(enqueuedB.job.id), "worker-b", "Telegram timeout #2", t1, 3, 30_000);
        expect(f2.status).toBe(jobs_service_1.JOB_STATUS.PENDING);
        expect(new Date(f2.nextAttemptAt).getTime()).toBe(t1.getTime() + 60_000);
        // Attempt 3 at t1 + 60s fails -> reaches maxAttempts=3 -> DEAD_LETTER!
        const t2 = new Date(t1.getTime() + 60_000);
        const c3 = await jobsService.claimNextJob(orgBId, "worker-b", t2, 60_000, "TELEGRAM_SEND");
        expect(c3?.attemptCount).toBe(3);
        const f3 = await jobsService.failJob(orgBId, BigInt(enqueuedB.job.id), "worker-b", "Telegram timeout #3", t2, 3, 30_000);
        expect(f3.status).toBe(jobs_service_1.JOB_STATUS.DEAD_LETTER);
        // No further claims possible after DEAD_LETTER
        expect(await jobsService.claimNextJob(orgBId, "worker-b", new Date(t2.getTime() + 3_600_000))).toBeNull();
    });
    it("T41 & T42 helpers: computes outlet timezone business date and redacts Bearer/Telegram secrets", () => {
        // 2026-12-07 18:00 UTC is already 2026-12-08 01:00 in Asia/Jakarta (+07:00)
        expect((0, notifications_helpers_1.computeOutletBusinessDate)(new Date("2026-12-07T18:00:00Z"), "Asia/Jakarta")).toBe("2026-12-08");
        // Same instant in UTC is still 2026-12-07
        expect((0, notifications_helpers_1.computeOutletBusinessDate)(new Date("2026-12-07T18:00:00Z"), "UTC")).toBe("2026-12-07");
        expect((0, notifications_helpers_1.redactSensitiveError)("Authorization: Bearer eyJhbGciOi.secret.token")).toBe("Authorization: Bearer [REDACTED]");
    });
});
//# sourceMappingURL=ks019-jobs.integration.spec.js.map