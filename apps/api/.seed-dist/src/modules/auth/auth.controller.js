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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../../common/errors/domain.exception");
const rate_limiter_1 = require("../../common/http/rate-limiter");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const auth_cookie_1 = require("./auth-cookie");
const auth_security_1 = require("./auth-security");
const auth_service_1 = require("./auth.service");
function readSingleHeader(headers, name) {
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
}
let AuthController = class AuthController {
    authService;
    loginLimiter = new rate_limiter_1.SlidingWindowRateLimiter(5, 60_000);
    recoveryLimiter = new rate_limiter_1.SlidingWindowRateLimiter(3, 60_000);
    constructor(authService) {
        this.authService = authService;
    }
    isProduction() {
        return process.env["NODE_ENV"] === "production";
    }
    getAllowedOrigins() {
        const configured = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";
        return configured
            .split(",")
            .map((origin) => origin.trim())
            .filter((origin) => origin.length > 0);
    }
    enforceRateLimit(limiter, key) {
        const status = limiter.checkAndConsume(key);
        if (!status.allowed) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.RATE_LIMITED, "Terlalu banyak percobaan. Coba lagi beberapa saat.", { retryAfterSeconds: status.retryAfterSeconds });
        }
    }
    async register(body, res) {
        const result = await this.authService.register(body);
        res.setHeader("Set-Cookie", (0, auth_cookie_1.buildSetSessionCookieHeader)(result.rawSessionToken, {
            isProduction: this.isProduction(),
        }));
        return { user: result.user };
    }
    async login(body, req, res) {
        const clientIp = readSingleHeader(req.headers, "x-forwarded-for") ?? "local";
        this.enforceRateLimit(this.loginLimiter, `login:${clientIp}:${body.email}`);
        const previousRawToken = (0, auth_cookie_1.parseSessionCookie)(readSingleHeader(req.headers, "cookie"));
        const result = await this.authService.login(body, previousRawToken);
        res.setHeader("Set-Cookie", (0, auth_cookie_1.buildSetSessionCookieHeader)(result.rawSessionToken, {
            isProduction: this.isProduction(),
        }));
        return { user: result.user };
    }
    async logout(req, res) {
        const originHeader = readSingleHeader(req.headers, "origin");
        if (!(0, auth_security_1.validateCsrfOrigin)(originHeader, this.getAllowedOrigins())) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Origin permintaan tidak diizinkan.");
        }
        const rawToken = (0, auth_cookie_1.parseSessionCookie)(readSingleHeader(req.headers, "cookie"));
        await this.authService.logout(rawToken);
        res.setHeader("Set-Cookie", (0, auth_cookie_1.buildClearSessionCookieHeader)(this.isProduction()));
        return { ok: true };
    }
    async recovery(body, req) {
        const clientIp = readSingleHeader(req.headers, "x-forwarded-for") ?? "local";
        this.enforceRateLimit(this.recoveryLimiter, `recovery:${clientIp}:${body.email}`);
        return this.authService.requestPasswordRecovery(body);
    }
    async reset(body) {
        return this.authService.resetPassword(body);
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)("register"),
    (0, common_1.HttpCode)(201),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.registerRequestSchema))),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, common_1.Post)("login"),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.loginRequestSchema))),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, common_1.Post)("logout"),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Post)("recovery"),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.recoveryRequestSchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "recovery", null);
__decorate([
    (0, common_1.Post)("reset"),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.resetPasswordRequestSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "reset", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)("auth"),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map