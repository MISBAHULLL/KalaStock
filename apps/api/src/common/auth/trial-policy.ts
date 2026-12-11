export const PRIVATE_TRIAL_DAYS = 7;
export const PRIVATE_TRIAL_MS = PRIVATE_TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const PROTECTED_DEMO_DOMAIN = "@kopikala.demo";

export type WorkspaceTrialMode = "SHARED_DEMO" | "PRIVATE_TRIAL" | "SUBSCRIBED";

export interface WorkspaceTrialStatus {
  readonly mode: WorkspaceTrialMode;
  readonly maxDays: number | null;
  readonly daysRemaining: number | null;
  readonly trialEndsAt: string | null;
  readonly isExpired: boolean;
}

export function isProtectedDemoEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(PROTECTED_DEMO_DOMAIN);
}

/**
 * Enforces the 7-day maximum window for self-registered private demo/trial outlets
 * while keeping shared demo accounts (`@kopikala.demo`) and paid organizations accessible.
 */
export function evaluateOrganizationTrial(
  organization: { readonly createdAt: Date; readonly status: string },
  userEmail: string,
  now: Date = new Date(),
): WorkspaceTrialStatus {
  if (isProtectedDemoEmail(userEmail)) {
    return {
      mode: "SHARED_DEMO",
      maxDays: null,
      daysRemaining: null,
      trialEndsAt: null,
      isExpired: false,
    };
  }

  if (organization.status === "PAID" || organization.status === "ENTERPRISE") {
    return {
      mode: "SUBSCRIBED",
      maxDays: null,
      daysRemaining: null,
      trialEndsAt: null,
      isExpired: false,
    };
  }

  const trialEndsAt = new Date(organization.createdAt.getTime() + PRIVATE_TRIAL_MS);
  const remainingMs = trialEndsAt.getTime() - now.getTime();
  const isExpired = remainingMs <= 0;
  const daysRemaining = isExpired
    ? 0
    : Math.min(PRIVATE_TRIAL_DAYS, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));

  return {
    mode: "PRIVATE_TRIAL",
    maxDays: PRIVATE_TRIAL_DAYS,
    daysRemaining,
    trialEndsAt: trialEndsAt.toISOString(),
    isExpired,
  };
}
