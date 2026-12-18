// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { pickProjectAsset, wantsExistingLogo } from "./project-image";

const img = (n: string) => ({
  role: "user",
  parts: [{ type: "file", url: `data:image/png;base64,${n}` }],
});
const logo = "data:image/png;base64,LOGO";
const shot = "data:image/png;base64,SHOT";

describe("logo attachment reuse", () => {
  test("logo-creation chip never claims an earlier photo as the logo", () => {
    const history = [img("SHOT")];
    expect(pickProjectAsset([], history, "Create a logo for my shop")).toEqual({});
    expect(pickProjectAsset([], history, "Meri shop ke liye logo banao")).toEqual({});
  });

  test("own-logo requests reuse the latest attachment", () => {
    const history = [{ role: "user", parts: [{ type: "file", url: shot }] }, { role: "user", parts: [{ type: "file", url: logo }] }];
    expect(pickProjectAsset([], history, "Ab meri shop ki website banao aur mera logo laga do")).toEqual({ logo });
    expect(pickProjectAsset([], history, "میری ویب سائٹ بناؤ اور میرا لوگو لگا دو")).toEqual({ logo });
  });

  test("logo attached in the build task itself is used", () => {
    const task = [{ role: "user", parts: [{ type: "file", url: logo }] }];
    expect(pickProjectAsset(task, task, "Website banao logo ke sath")).toEqual({ logo });
  });

  test("wantsExistingLogo distinguishes create vs use", () => {
    expect(wantsExistingLogo("Create a logo for my shop")).toBe(false);
    expect(wantsExistingLogo("mera logo laga do")).toBe(true);
    expect(wantsExistingLogo("make a website")).toBe(false);
  });
});
