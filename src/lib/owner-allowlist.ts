/** App Advisor / owner pages: exactly Imran's two accounts, nobody else. */
export const OWNER_EMAILS = ["noquitai1@gmail.com", "ranaimranp2@gmail.com"] as const;

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return (OWNER_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}
