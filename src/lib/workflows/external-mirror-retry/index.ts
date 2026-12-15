import { createWorkflow } from "@lovable.dev/workflows-sdk";

export const externalMirrorRetry = createWorkflow({
  id: "external-mirror-retry",
  version: "v1",
  description: "Retries failed external copies of conversations, messages and memories without changing primary app data or reads.",
}).handler(async (ctx) => {
  return await ctx.step("retry-pending-mirrors", async () => {
    const { retryHeavyMirrorOutbox } = await import("../../heavy-mirror.server");
    return retryHeavyMirrorOutbox(25);
  }, {
    timeout: 600000,
    retry: { maxAttempts: 2, backoff: "exponential", baseMs: 1000 },
    meta: {
      title: "Retry failed mirror writes",
      description: `Checks for external conversation, message and memory copies that previously failed.
- Retries at most 25 eligible changes in one run.
- Waits longer after repeated failures, up to one day.
- Prevents overlapping maintenance runs from claiming the same change.
- Keeps Lovable Cloud as the source of truth and leaves app reads unchanged.
- Does nothing when either mirror switch is off.`,
    },
  });
});
