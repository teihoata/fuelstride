/** Who may sign in. `null` means no list is set, so nothing is restricted. */
export type AllowedEmails = ReadonlySet<string> | '*' | null;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Reads `AUTH_ALLOWED_EMAILS`. A variable that is set but names nobody allows nobody, so removing
 * the last address ends access instead of opening the server to everyone.
 */
export function parseAllowedEmails(value: string | undefined): AllowedEmails {
  if (value === undefined) return null;
  const entries = value
    .split(',')
    .map(normalizeEmail)
    .filter((entry) => entry.length > 0);
  return entries.includes('*') ? '*' : new Set(entries);
}

export function isEmailAllowed(allowed: AllowedEmails, email: string): boolean {
  return allowed === null || allowed === '*' || allowed.has(normalizeEmail(email));
}
