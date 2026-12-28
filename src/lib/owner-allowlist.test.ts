import { describe, expect, test } from "bun:test";
import { isOwnerEmail, OWNER_EMAILS } from "./owner-allowlist";

describe("owner allowlist", () => {
  test("exactly the two owner emails", () => {
    expect([...OWNER_EMAILS]).toEqual(["noquitai1@gmail.com", "ranaimranp2@gmail.com"]);
    expect(isOwnerEmail("noquitai1@gmail.com")).toBe(true);
    expect(isOwnerEmail("ranaimranp2@gmail.com")).toBe(true);
  });
  test("case and spaces do not matter", () => {
    expect(isOwnerEmail("  RanaImranP2@Gmail.com ")).toBe(true);
    expect(isOwnerEmail("NOQUITAI1@GMAIL.COM")).toBe(true);
  });
  test("everyone else is denied", () => {
    expect(isOwnerEmail("ranaimranp1@gmail.com")).toBe(false);
    expect(isOwnerEmail("someone@gmail.com")).toBe(false);
    expect(isOwnerEmail("")).toBe(false);
    expect(isOwnerEmail(null)).toBe(false);
    expect(isOwnerEmail(undefined)).toBe(false);
  });
});
