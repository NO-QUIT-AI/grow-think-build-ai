// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { classifyAuthError, isValidEmail, resetRedirectUrl } from "./auth-errors";

describe("classifyAuthError", () => {
  test("maps common supabase errors", () => {
    expect(classifyAuthError("Invalid login credentials")).toBe("wrongCredentials");
    expect(classifyAuthError("Email not confirmed")).toBe("notConfirmed");
    expect(classifyAuthError("User already registered")).toBe("alreadyRegistered");
    expect(classifyAuthError("Email rate limit exceeded")).toBe("rateLimited");
    expect(classifyAuthError("Password should be at least 6 characters")).toBe("weakPassword");
    expect(classifyAuthError("Unable to validate email address: invalid format")).toBe("invalidEmail");
    expect(classifyAuthError("Token has expired or is invalid")).toBe("expiredLink");
    expect(classifyAuthError("Failed to fetch")).toBe("network");
    expect(classifyAuthError("something else")).toBe("unknown");
  });
  test("email + redirect", () => {
    expect(isValidEmail("a@b.com")).toBe(true);
    expect(isValidEmail("a@b")).toBe(false);
    expect(resetRedirectUrl("https://noquitai.com/")).toBe("https://noquitai.com/reset-password");
  });
});
