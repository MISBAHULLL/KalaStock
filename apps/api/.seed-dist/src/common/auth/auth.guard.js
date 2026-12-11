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
exports.AuthGuard = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const prisma_service_1 = require("../../database/prisma.service");
const auth_cookie_1 = require("../../modules/auth/auth-cookie");
const auth_crypto_1 = require("../../modules/auth/auth-crypto");
const auth_security_1 = require("../../modules/auth/auth-security");
const domain_exception_1 = require("../errors/domain.exception");
let AuthGuard = class AuthGuard {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        const rawCookieHeader = req.headers["cookie"];
        const cookieHeader = Array.isArray(rawCookieHeader) ? rawCookieHeader[0] : rawCookieHeader;
        const rawToken = (0, auth_cookie_1.parseSessionCookie)(cookieHeader);
        if (!rawToken) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.UNAUTHENTICATED, "Sesi login tidak ditemukan.");
        }
        const tokenHash = (0, auth_crypto_1.hashToken)(rawToken);
        const session = await this.prisma.session.findUnique({
            where: { tokenHash },
            include: {
                user: {
                    select: { id: true, email: true, status: true },
                },
            },
        });
        if (!session || !(0, auth_security_1.isSessionValid)(session) || session.user.status !== "ACTIVE") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.UNAUTHENTICATED, "Sesi login tidak valid atau kedaluwarsa.");
        }
        req.authUser = {
            userId: session.user.id,
            email: session.user.email,
            sessionId: session.id,
        };
        return true;
    }
};
exports.AuthGuard = AuthGuard;
exports.AuthGuard = AuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuthGuard);
//# sourceMappingURL=auth.guard.js.map