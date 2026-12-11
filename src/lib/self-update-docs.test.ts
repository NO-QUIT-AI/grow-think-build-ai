import { describe, expect, it } from "vitest";
import { updatePath } from "@/lib/self-update-rules";

describe("self-update docs readiness", () => {
  it("allows documenting the self-update workflow in docs", () => {
    expect(updatePath.safeParse("docs/self-update.md").success).toBe(true);
    expect(updatePath.safeParse("README.md").success).toBe(true);
  });

  it("still rejects sensitive and binary paths", () => {
    expect(updatePath.safeParse(".env").success).toBe(false);
    expect(updatePath.safeParse("secrets/key.ts").success).toBe(false);
    expect(updatePath.safeParse("public/logo.png").success).toBe(false);
  });
});

// NOTE: tests were NOT run in this proposal. Run `npm run typecheck` locally.
