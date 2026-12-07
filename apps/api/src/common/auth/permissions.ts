/**
 * Canonical backend permission registry aligned with docs/SDD.md §18.
 */
export const PERMISSIONS = {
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
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ORG_ROLES = {
  OWNER: "OWNER",
  MANAGER: "MANAGER",
  INVENTORY_STAFF: "INVENTORY_STAFF",
  SALES_STAFF: "SALES_STAFF",
  /** Backward-compatible MVP operational staff role. */
  STAFF: "STAFF",
} as const;

export type OrgRole = (typeof ORG_ROLES)[keyof typeof ORG_ROLES];

const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERMISSIONS);

/**
 * V1 Granular RBAC matrix aligned with docs/PRD.md §2, docs/SDD.md §4 & T36:
 * - OWNER: full permissions including cost.read, cost.adjust, correction.approve, settings.write, team.manage, audit.read.
 * - MANAGER: operations + recipe publishing + cost/report/audit visibility (NO team.manage, settings.write, cost.adjust, or correction.approve).
 * - INVENTORY_STAFF: purchasing, inventory, production, waste/opname (NO cost.read, NO sales.*, NO approvals/team/audit).
 * - SALES_STAFF: manual sales & POS CSV import (NO cost.read, NO purchasing/production, NO approvals/team/audit).
 * - STAFF: backward-compatible MVP operational staff role (NO cost.read, NO approvals/team/settings/audit).
 */
const ROLE_PERMISSION_MAP: Record<OrgRole, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>(ALL_PERMISSIONS),
  MANAGER: new Set<Permission>([
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.CATALOG_WRITE,
    PERMISSIONS.PURCHASE_READ,
    PERMISSIONS.PURCHASE_WRITE,
    PERMISSIONS.PURCHASE_POST,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_WRITE,
    PERMISSIONS.INVENTORY_POST,
    PERMISSIONS.RECIPE_READ,
    PERMISSIONS.RECIPE_WRITE,
    PERMISSIONS.RECIPE_PUBLISH,
    PERMISSIONS.PRODUCTION_READ,
    PERMISSIONS.PRODUCTION_WRITE,
    PERMISSIONS.PRODUCTION_POST,
    PERMISSIONS.SALES_READ,
    PERMISSIONS.SALES_WRITE,
    PERMISSIONS.SALES_POST,
    PERMISSIONS.SALES_IMPORT,
    PERMISSIONS.MAPPING_WRITE,
    PERMISSIONS.COST_READ,
    PERMISSIONS.CORRECTION_WRITE,
    PERMISSIONS.AUDIT_READ,
  ]),
  INVENTORY_STAFF: new Set<Permission>([
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.PURCHASE_READ,
    PERMISSIONS.PURCHASE_WRITE,
    PERMISSIONS.PURCHASE_POST,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_WRITE,
    PERMISSIONS.INVENTORY_POST,
    PERMISSIONS.RECIPE_READ,
    PERMISSIONS.PRODUCTION_READ,
    PERMISSIONS.PRODUCTION_WRITE,
    PERMISSIONS.PRODUCTION_POST,
  ]),
  SALES_STAFF: new Set<Permission>([
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.RECIPE_READ,
    PERMISSIONS.SALES_READ,
    PERMISSIONS.SALES_WRITE,
    PERMISSIONS.SALES_POST,
    PERMISSIONS.SALES_IMPORT,
  ]),
  STAFF: new Set<Permission>([
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.PURCHASE_READ,
    PERMISSIONS.PURCHASE_WRITE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_WRITE,
    PERMISSIONS.INVENTORY_POST,
    PERMISSIONS.RECIPE_READ,
    PERMISSIONS.PRODUCTION_READ,
    PERMISSIONS.PRODUCTION_WRITE,
    PERMISSIONS.SALES_READ,
    PERMISSIONS.SALES_WRITE,
    PERMISSIONS.SALES_POST,
    PERMISSIONS.SALES_IMPORT,
  ]),
};

export function isOrgRole(value: string): value is OrgRole {
  return (
    value === ORG_ROLES.OWNER ||
    value === ORG_ROLES.MANAGER ||
    value === ORG_ROLES.INVENTORY_STAFF ||
    value === ORG_ROLES.SALES_STAFF ||
    value === ORG_ROLES.STAFF
  );
}

export function getPermissionsForRole(role: OrgRole): ReadonlySet<Permission> {
  return ROLE_PERMISSION_MAP[role];
}

export function hasRequiredPermissions(
  granted: ReadonlySet<Permission>,
  required: readonly Permission[],
): boolean {
  return required.every((permission) => granted.has(permission));
}

export function redactCostFields<T extends Record<string, unknown>>(
  record: T,
  granted: ReadonlySet<Permission>,
  costKeys: readonly (keyof T)[],
): Partial<T> {
  const result: Partial<T> = { ...record };

  if (granted.has(PERMISSIONS.COST_READ)) {
    return result;
  }

  for (const key of costKeys) {
    delete result[key];
  }

  return result;
}
