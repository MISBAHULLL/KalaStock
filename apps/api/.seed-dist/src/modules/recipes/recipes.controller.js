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
exports.RecipesController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const recipes_service_1 = require("./recipes.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
function parseRecipeId(raw) {
    const parsed = contracts_1.idStringSchema.safeParse(raw);
    if (!parsed.success) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID resep tidak valid.");
    }
    return BigInt(parsed.data);
}
let RecipesController = class RecipesController {
    recipesService;
    constructor(recipesService) {
        this.recipesService = recipesService;
    }
    async listRecipes(req) {
        const items = await this.recipesService.listRecipes(requireTenant(req));
        return { items };
    }
    async estimateRecipeCost(req, rawId, rawAsOf) {
        let asOf;
        if (rawAsOf !== undefined && rawAsOf.trim() !== "") {
            const parsed = contracts_1.isoTimestampSchema.safeParse(rawAsOf);
            if (!parsed.success) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Parameter asOf harus berupa timestamp ISO-8601 yang valid.");
            }
            asOf = new Date(parsed.data);
        }
        return this.recipesService.estimateRecipeCost(requireTenant(req), parseRecipeId(rawId), asOf);
    }
    async createDraft(req, body) {
        return this.recipesService.createDraft(requireTenant(req), body);
    }
    async updateDraft(req, rawId, body) {
        return this.recipesService.updateDraft(requireTenant(req), parseRecipeId(rawId), body);
    }
    async publishRecipe(req, rawId, body) {
        return this.recipesService.publishRecipe(requireTenant(req), parseRecipeId(rawId), body);
    }
};
exports.RecipesController = RecipesController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.RECIPE_READ),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RecipesController.prototype, "listRecipes", null);
__decorate([
    (0, common_1.Get)(":id/cost"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.RECIPE_READ, permissions_1.PERMISSIONS.COST_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Query)("asOf")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], RecipesController.prototype, "estimateRecipeCost", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.RECIPE_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.createRecipeDraftSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], RecipesController.prototype, "createDraft", null);
__decorate([
    (0, common_1.Patch)(":id"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.RECIPE_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.updateRecipeDraftSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], RecipesController.prototype, "updateDraft", null);
__decorate([
    (0, common_1.Post)(":id/publish"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.RECIPE_PUBLISH),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.publishRecipeSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], RecipesController.prototype, "publishRecipe", null);
exports.RecipesController = RecipesController = __decorate([
    (0, common_1.Controller)("recipes"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [recipes_service_1.RecipesService])
], RecipesController);
//# sourceMappingURL=recipes.controller.js.map