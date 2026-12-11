"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ORG_ROLES = exports.PERMISSIONS = void 0;
exports.isOrgRole = isOrgRole;
exports.getPermissionsForRole = getPermissionsForRole;
exports.hasRequiredPermissions = hasRequiredPermissions;
exports.redactCostFields = redactCostFields;
/**
 * Canonical backend permission registry aligned with docs/SDD.md §18.
 */
exports.PERMISSIONS = {
    CATALOG_READ: "catalog.read",
    CATALOG_WRITE: "catalog.write",
    PURCHASE_READ: "purchase.read",
    PURCHASE_WRITE: "purchase.write",
    PURCHASE_POST: "purchase.post",
    INVENTORY_READ: "inventory.read",
    INVENTORY_WRITE: "inventory.write",
    INVENTORY_POST: "inventory.post",
    RECIPE_READ: "recipe.read",
    RECIPE_WRITE: "recipe.write",
    RECIPE_PUBLISH: "recipe.publish",
    PRODUCTION_READ: "production.read",
    PRODUCTION_WRITE: "production.write",
    PRODUCTION_POST: "production.post",
    SALES_READ: "sales.read",
    SALES_WRITE: "sales.write",
    SALES_POST: "sales.post",
    SALES_IMPORT: "sales.import",
    MAPPING_WRITE: "mapping.write",
    COST_READ: "cost.read",
    COST_ADJUST: "cost.adjust",
    CORRECTION_WRITE: "correction.write",
    CORRECTION_APPROVE: "correction.approve",
    SETTINGS_WRITE: "settings.write",
    AUDIT_READ: "audit.read",
    TEAM_MANAGE: "team.manage",
};
exports.ORG_ROLES = {
    OWNER: "OWNER",
    MANAGER: "MANAGER",
    INVENTORY_STAFF: "INVENTORY_STAFF",
    SALES_STAFF: "SALES_STAFF",
    /** Backward-compatible MVP operational staff role. */
    STAFF: "STAFF",
};
const ALL_PERMISSIONS = Object.values(exports.PERMISSIONS);
/**
 * V1 Granular RBAC matrix aligned with docs/PRD.md §2, docs/SDD.md §4 & T36:
 * - OWNER: full permissions including cost.read, cost.adjust, correction.approve, settings.write, team.manage, audit.read.
 * - MANAGER: operations + recipe publishing + cost/report/audit visibility (NO team.manage, settings.write, cost.adjust, or correction.approve).
 * - INVENTORY_STAFF: purchasing, inventory, production, waste/opname (NO cost.read, NO sales.*, NO approvals/team/audit).
 * - SALES_STAFF: manual sales & POS CSV import (NO cost.read, NO purchasing/production, NO approvals/team/audit).
 * - STAFF: backward-compatible MVP operational staff role (NO cost.read, NO approvals/team/settings/audit).
 */
const ROLE_PERMISSION_MAP = {
    OWNER: new Set(ALL_PERMISSIONS),
    MANAGER: new Set([
        exports.PERMISSIONS.CATALOG_READ,
        exports.PERMISSIONS.CATALOG_WRITE,
        exports.PERMISSIONS.PURCHASE_READ,
        exports.PERMISSIONS.PURCHASE_WRITE,
        exports.PERMISSIONS.PURCHASE_POST,
        exports.PERMISSIONS.INVENTORY_READ,
        exports.PERMISSIONS.INVENTORY_WRITE,
        exports.PERMISSIONS.INVENTORY_POST,
        exports.PERMISSIONS.RECIPE_READ,
        exports.PERMISSIONS.RECIPE_WRITE,
        exports.PERMISSIONS.RECIPE_PUBLISH,
        exports.PERMISSIONS.PRODUCTION_READ,
        exports.PERMISSIONS.PRODUCTION_WRITE,
        exports.PERMISSIONS.PRODUCTION_POST,
        exports.PERMISSIONS.SALES_READ,
        exports.PERMISSIONS.SALES_WRITE,
        exports.PERMISSIONS.SALES_POST,
        exports.PERMISSIONS.SALES_IMPORT,
        exports.PERMISSIONS.MAPPING_WRITE,
        exports.PERMISSIONS.COST_READ,
        exports.PERMISSIONS.CORRECTION_WRITE,
        exports.PERMISSIONS.AUDIT_READ,
    ]),
    INVENTORY_STAFF: new Set([
        exports.PERMISSIONS.CATALOG_READ,
        exports.PERMISSIONS.PURCHASE_READ,
        exports.PERMISSIONS.PURCHASE_WRITE,
        exports.PERMISSIONS.PURCHASE_POST,
        exports.PERMISSIONS.INVENTORY_READ,
        exports.PERMISSIONS.INVENTORY_WRITE,
        exports.PERMISSIONS.INVENTORY_POST,
        exports.PERMISSIONS.RECIPE_READ,
        exports.PERMISSIONS.PRODUCTION_READ,
        exports.PERMISSIONS.PRODUCTION_WRITE,
        exports.PERMISSIONS.PRODUCTION_POST,
    ]),
    SALES_STAFF: new Set([
        exports.PERMISSIONS.CATALOG_READ,
        exports.PERMISSIONS.INVENTORY_READ,
        exports.PERMISSIONS.RECIPE_READ,
        exports.PERMISSIONS.SALES_READ,
        exports.PERMISSIONS.SALES_WRITE,
        exports.PERMISSIONS.SALES_POST,
        exports.PERMISSIONS.SALES_IMPORT,
    ]),
    STAFF: new Set([
        exports.PERMISSIONS.CATALOG_READ,
        exports.PERMISSIONS.PURCHASE_READ,
        exports.PERMISSIONS.PURCHASE_WRITE,
        exports.PERMISSIONS.INVENTORY_READ,
        exports.PERMISSIONS.INVENTORY_WRITE,
        exports.PERMISSIONS.INVENTORY_POST,
        exports.PERMISSIONS.RECIPE_READ,
        exports.PERMISSIONS.PRODUCTION_READ,
        exports.PERMISSIONS.PRODUCTION_WRITE,
        exports.PERMISSIONS.SALES_READ,
        exports.PERMISSIONS.SALES_WRITE,
        exports.PERMISSIONS.SALES_POST,
        exports.PERMISSIONS.SALES_IMPORT,
    ]),
};
function isOrgRole(value) {
    return (value === exports.ORG_ROLES.OWNER ||
        value === exports.ORG_ROLES.MANAGER ||
        value === exports.ORG_ROLES.INVENTORY_STAFF ||
        value === exports.ORG_ROLES.SALES_STAFF ||
        value === exports.ORG_ROLES.STAFF);
}
function getPermissionsForRole(role) {
    return ROLE_PERMISSION_MAP[role];
}
function hasRequiredPermissions(granted, required) {
    return required.every((permission) => granted.has(permission));
}
function redactCostFields(record, granted, costKeys) {
    const result = { ...record };
    if (granted.has(exports.PERMISSIONS.COST_READ)) {
        return result;
    }
    for (const key of costKeys) {
        delete result[key];
    }
    return result;
}
//# sourceMappingURL=permissions.js.map