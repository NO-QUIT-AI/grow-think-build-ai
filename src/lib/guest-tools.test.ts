// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { GUEST_USER_ID, isGuestToolPath, isGuestUserId, shouldPersistForUser } from "./guest-tools";

describe("guest tools", () => {
  test("free on-device tools open for guests", () => {
    for (const p of ["/passport-photo", "/background-remover", "/template-studio", "/cv", "/qr-shop-maker", "/qr-menu-maker", "/whatsapp-order-maker", "/invoice-maker", "/business-card-maker", "/logo-maker", "/video-voice-cleaner", "/video-background-changer", "/bol-kar-kaam"]) {
      expect(isGuestToolPath(p)).toBe(true);
    }
  });
  test("account features stay locked", () => {
    for (const p of ["/", "/community", "/messages", "/earn", "/studio", "/admin/owner", "/passport-photo/extra", "/cv2"]) {
      expect(isGuestToolPath(p)).toBe(false);
    }
  });
  test("guest template select must not load or save account data", () => {
    // Template Studio gates its selections query and save mutation on this.
    expect(shouldPersistForUser(GUEST_USER_ID)).toBe(false);
    expect(shouldPersistForUser("some-uuid")).toBe(true);
    expect(shouldPersistForUser(null)).toBe(true);
  });
  test("guest id check", () => {
    expect(isGuestUserId(GUEST_USER_ID)).toBe(true);
    expect(isGuestUserId("some-uuid")).toBe(false);
    expect(isGuestUserId(null)).toBe(false);
  });
});
