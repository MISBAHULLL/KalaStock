export interface SessionValidityRecord {
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

export function validateCsrfOrigin(
  originHeader: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!originHeader || originHeader === "null") {
    return false;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (
    (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") ||
    parsedOrigin.origin === "null"
  ) {
    return false;
  }

  for (const allowed of allowedOrigins) {
    try {
      const allowedUrl = new URL(allowed);
      if (parsedOrigin.origin === allowedUrl.origin) {
        return true;
      }
    } catch {
      continue;
    }
  }

  return false;
}

export function isSessionValid(
  session: SessionValidityRecord | null,
  now: Date = new Date(),
): boolean {
  if (session === null) {
    return false;
  }

  if (session.revokedAt !== null) {
    return false;
  }

  return session.expiresAt.getTime() > now.getTime();
}
