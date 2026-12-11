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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = exports.GENERIC_RECOVERY_MESSAGE = exports.RECOVERY_TOKEN_TTL_MS = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const auth_cookie_1 = require("./auth-cookie");
const auth_crypto_1 = require("./auth-crypto");
const recovery_mailer_port_1 = require("./recovery-mailer.port");
exports.RECOVERY_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 menit
exports.GENERIC_RECOVERY_MESSAGE = "Jika email terdaftar, tautan pemulihan password telah dikirim.";
let AuthService = class AuthService {
    prisma;
    recoveryMailer;
    constructor(prisma, recoveryMailer) {
        this.prisma = prisma;
        this.recoveryMailer = recoveryMailer;
    }
    async register(input, now = new Date()) {
        const existing = await this.prisma.user.findFirst({
            where: { email: input.email },
            select: { id: true },
        });
        if (existing) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Email sudah terdaftar.", { field: "email" }, 409);
        }
        const passwordHash = await (0, auth_crypto_1.hashPassword)(input.password);
        const rawSessionToken = (0, auth_crypto_1.generateOpaqueToken)();
        const tokenHash = (0, auth_crypto_1.hashToken)(rawSessionToken);
        const expiresAt = new Date(now.getTime() + auth_cookie_1.SESSION_TTL_MS);
        const createdUser = await this.prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    email: input.email,
                    passwordHash,
                    status: "ACTIVE",
                },
            });
            await tx.session.create({
                data: {
                    userId: user.id,
                    tokenHash,
                    expiresAt,
                },
            });
            return user;
        });
        return {
            user: {
                id: createdUser.id.toString(),
                email: createdUser.email,
                status: createdUser.status,
                createdAt: createdUser.createdAt.toISOString(),
            },
            rawSessionToken,
        };
    }
    async login(input, previousRawToken, now = new Date()) {
        const user = await this.prisma.user.findFirst({
            where: { email: input.email },
        });
        if (!user || user.status !== "ACTIVE") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.UNAUTHENTICATED, "Email atau password salah.");
        }
        const passwordMatched = await (0, auth_crypto_1.verifyPassword)(input.password, user.passwordHash);
        if (!passwordMatched) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.UNAUTHENTICATED, "Email atau password salah.");
        }
        const rawSessionToken = (0, auth_crypto_1.generateOpaqueToken)();
        const newTokenHash = (0, auth_crypto_1.hashToken)(rawSessionToken);
        const expiresAt = new Date(now.getTime() + auth_cookie_1.SESSION_TTL_MS);
        const previousTokenHash = previousRawToken ? (0, auth_crypto_1.hashToken)(previousRawToken) : null;
        // Session rotation: revoke old cookie session (if present) and issue fresh session atomically.
        await this.prisma.$transaction(async (tx) => {
            if (previousTokenHash) {
                await tx.session.updateMany({
                    where: { tokenHash: previousTokenHash, revokedAt: null },
                    data: { revokedAt: now },
                });
            }
            await tx.session.create({
                data: {
                    userId: user.id,
                    tokenHash: newTokenHash,
                    expiresAt,
                },
            });
        });
        return {
            user: {
                id: user.id.toString(),
                email: user.email,
                status: user.status,
                createdAt: user.createdAt.toISOString(),
            },
            rawSessionToken,
        };
    }
    async logout(rawToken, now = new Date()) {
        if (!rawToken) {
            return;
        }
        const tokenHash = (0, auth_crypto_1.hashToken)(rawToken);
        await this.prisma.session.updateMany({
            where: { tokenHash, revokedAt: null },
            data: { revokedAt: now },
        });
    }
    async requestPasswordRecovery(input, now = new Date()) {
        const user = await this.prisma.user.findFirst({
            where: { email: input.email, status: "ACTIVE" },
            select: { id: true, email: true },
        });
        if (user) {
            const rawToken = (0, auth_crypto_1.generateOpaqueToken)();
            const tokenHash = (0, auth_crypto_1.hashToken)(rawToken);
            const expiresAt = new Date(now.getTime() + exports.RECOVERY_TOKEN_TTL_MS);
            await this.prisma.passwordResetToken.create({
                data: {
                    userId: user.id,
                    tokenHash,
                    expiresAt,
                },
            });
            if (this.recoveryMailer) {
                await this.recoveryMailer.sendPasswordResetEmail(user.email, rawToken);
            }
        }
        // Always return generic acknowledgement to prevent account enumeration (SDD §18).
        return { message: exports.GENERIC_RECOVERY_MESSAGE };
    }
    async resetPassword(input, now = new Date()) {
        const tokenHash = (0, auth_crypto_1.hashToken)(input.token);
        const resetRecord = await this.prisma.passwordResetToken.findUnique({
            where: { tokenHash },
            select: { id: true, userId: true, expiresAt: true, usedAt: true },
        });
        if (!resetRecord ||
            resetRecord.usedAt !== null ||
            resetRecord.expiresAt.getTime() <= now.getTime()) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Token pemulihan tidak valid atau sudah kedaluwarsa.");
        }
        const newPasswordHash = await (0, auth_crypto_1.hashPassword)(input.password);
        await this.prisma.$transaction(async (tx) => {
            // Single-use race protection: only succeed if token is still unused.
            const consumed = await tx.passwordResetToken.updateMany({
                where: { id: resetRecord.id, usedAt: null },
                data: { usedAt: now },
            });
            if (consumed.count !== 1) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Token pemulihan sudah digunakan.");
            }
            await tx.user.update({
                where: { id: resetRecord.userId },
                data: { passwordHash: newPasswordHash },
            });
            // Revoke all active sessions on password reset (SDD §4).
            await tx.session.updateMany({
                where: { userId: resetRecord.userId, revokedAt: null },
                data: { revokedAt: now },
            });
        });
        return { ok: true };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __param(1, (0, common_1.Inject)(recovery_mailer_port_1.RECOVERY_MAILER_TOKEN)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Object])
], AuthService);
//# sourceMappingURL=auth.service.js.map