// @ts-nocheck -- bun:test types are not in the app tsconfig (same as other lib tests)
import { describe, expect, test } from "bun:test";

const migration = () =>
  Bun.file(
    new URL(
      "../../supabase/migrations/20260907120000_coins_farming_clawback.sql",
      import.meta.url,
    ),
  ).text();

describe("coins farming clawback (batch 1 item 2)", () => {
  test("post delete claws back the +10 award, floored at 0", async () => {
    const sql = await migration();
    expect(sql).toContain("reputation_points + 10");
    expect(sql).toContain("GREATEST(0, reputation_points - 10)");
    expect(sql).toContain(
      "CREATE TRIGGER trg_post_reputation AFTER INSERT OR DELETE ON public.community_posts",
    );
  });

  test("comment delete claws back the +5 award, floored at 0", async () => {
    const sql = await migration();
    expect(sql).toContain("reputation_points + 5");
    expect(sql).toContain("GREATEST(0, reputation_points - 5)");
    expect(sql).toContain(
      "CREATE TRIGGER trg_post_comment_count AFTER INSERT OR DELETE ON public.post_comments",
    );
  });

  test("delete-repost loop nets zero: award and clawback amounts match", async () => {
    const sql = await migration();
    const awards = [...sql.matchAll(/reputation_points \+ (\d+)/g)].map((m) =>
      Number(m[1]),
    );
    const clawbacks = [
      ...sql.matchAll(/GREATEST\(0, reputation_points - (\d+)\)/g),
    ].map((m) => Number(m[1]));
    expect(awards.sort()).toEqual(clawbacks.sort());
    expect(awards.length).toBe(2);
  });
});
