// Guest access: free on-device tools work without an account.
// Login stays optional — only needed to save/sync, publish, use AI
// features, chat/community and NQAI points. Server APIs keep their own
// auth checks, so a guest can never spend AI credits or write cloud data.
export const GUEST_USER_ID = "guest";

/** Routes (without leading slash) a guest may open without signing in. */
export const GUEST_TOOL_PATHS = [
  "passport-photo",
  "background-remover",
  "template-studio",
  "cv",
  "qr-shop-maker",
  "qr-menu-maker",
  "whatsapp-order-maker",
  "invoice-maker",
  "business-card-maker",
  "logo-maker",
  "video-voice-cleaner",
  "video-background-changer",
  "bol-kar-kaam",
  "urdu-sunao",
] as const;

export function isGuestToolPath(pathname: string): boolean {
  const clean = pathname.replace(/^\/+|\/+$/g, "").split("?")[0] ?? "";
  return (GUEST_TOOL_PATHS as readonly string[]).includes(clean);
}

export function isGuestUserId(userId: string | null | undefined): boolean {
  return userId === GUEST_USER_ID;
}

/** Guests may use the tools, but nothing may be loaded from or saved to
 *  an account for them (the literal "guest" id has no database row). */
export function shouldPersistForUser(userId: string | null | undefined): boolean {
  return !isGuestUserId(userId);
}
