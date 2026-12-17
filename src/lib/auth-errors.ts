// Map raw Supabase auth errors to clear, friendly keys (i18n in home-auth).
export type AuthErrorKind =
  | "wrongCredentials" | "notConfirmed" | "alreadyRegistered"
  | "rateLimited" | "weakPassword" | "invalidEmail" | "expiredLink" | "network" | "unknown";

export function classifyAuthError(message: string): AuthErrorKind {
  const m = message.toLowerCase();
  if (/invalid login credentials|invalid email or password/.test(m)) return "wrongCredentials";
  if (/not confirmed|confirm your email/.test(m)) return "notConfirmed";
  if (/already registered|already exists|user already/.test(m)) return "alreadyRegistered";
  if (/rate limit|too many|for security purposes.*after \d+ seconds/.test(m)) return "rateLimited";
  if (/password.*(at least|too short|weak|should be)/.test(m)) return "weakPassword";
  if (/invalid email|unable to validate email|email address.*invalid/.test(m)) return "invalidEmail";
  if (/expired|invalid.*(token|link)|otp_expired|access_denied/.test(m)) return "expiredLink";
  if (/fetch|network|failed to fetch|timeout/.test(m)) return "network";
  return "unknown";
}

export const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
export const resetRedirectUrl = (origin: string) => `${origin.replace(/\/$/, "")}/reset-password`;
