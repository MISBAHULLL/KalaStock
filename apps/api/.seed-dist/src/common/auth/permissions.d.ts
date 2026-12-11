/**
 * Canonical backend permission registry aligned with docs/SDD.md §18.
 */
export declare const PERMISSIONS: {
    readonly CATALOG_READ: "catalog.read";
    readonly CATALOG_WRITE: "catalog.write";
    readonly PURCHASE_READ: "purchase.read";
    readonly PURCHASE_WRITE: "purchase.write";
    readonly PURCHASE_POST: "purchase.post";
    readonly INVENTORY_READ: "inventory.read";
    readonly INVENTORY_WRITE: "inventory.write";
    readonly INVENTORY_POST: "inventory.post";
    readonly RECIPE_READ: "recipe.read";
    readonly RECIPE_WRITE: "recipe.write";
    readonly RECIPE_PUBLISH: "recipe.publish";
    readonly PRODUCTION_READ: "production.read";
    readonly PRODUCTION_WRITE: "production.write";
    readonly PRODUCTION_POST: "production.post";
    readonly SALES_READ: "sales.read";
    readonly SALES_WRITE: "sales.write";
    readonly SALES_POST: "sales.post";
    readonly SALES_IMPORT: "sales.import";
    readonly MAPPING_WRITE: "mapping.write";
    readonly COST_READ: "cost.read";
    readonly COST_ADJUST: "cost.adjust";
    readonly CORRECTION_WRITE: "correction.write";
    readonly CORRECTION_APPROVE: "correction.approve";
    readonly SETTINGS_WRITE: "settings.write";
    readonly AUDIT_READ: "audit.read";
    readonly TEAM_MANAGE: "team.manage";
};
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export declare const ORG_ROLES: {
    readonly OWNER: "OWNER";
    readonly MANAGER: "MANAGER";
    readonly INVENTORY_STAFF: "INVENTORY_STAFF";
    readonly SALES_STAFF: "SALES_STAFF";
    /** Backward-compatible MVP operational staff role. */
    readonly STAFF: "STAFF";
};
export type OrgRole = (typeof ORG_ROLES)[keyof typeof ORG_ROLES];
export declare function isOrgRole(value: string): value is OrgRole;
export declare function getPermissionsForRole(role: OrgRole): ReadonlySet<Permission>;
export declare function hasRequiredPermissions(granted: ReadonlySet<Permission>, required: readonly Permission[]): boolean;
export declare function redactCostFields<T extends Record<string, unknown>>(record: T, granted: ReadonlySet<Permission>, costKeys: readonly (keyof T)[]): Partial<T>;
//# sourceMappingURL=permissions.d.ts.map