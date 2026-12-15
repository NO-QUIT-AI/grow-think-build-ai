import { createWorkflow } from "@lovable.dev/workflows-sdk";

// v1 stays while the published app still runs it.
const externalMirrorRetryV1 = createWorkflow({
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

export const externalMirrorRetry = createWorkflow({
  id: "external-mirror-retry",
  version: "v2",
  description: "Retries failed external copies of conversations, messages and memories without changing primary app data or reads.",
}).previousVersions([externalMirrorRetryV1]).handler(async (ctx) => {
  return await ctx.step("retry-pending-mirrors", async () => {
    const { drainHeavyMirrorOutbox } = await import("../../heavy-mirror.server");
    return drainHeavyMirrorOutbox();
  }, {
    timeout: 600000,
    retry: { maxAttempts: 2, backoff: "exponential", baseMs: 1000 },
    meta: {
      title: "Retry failed mirror writes",
      description: `Checks for external conversation, message and memory copies that previously failed.
- Retries up to 100 eligible changes in one run, in batches of 25, and stops at the first failure.
- Waits longer after repeated failures, up to one day.
- Prevents overlapping maintenance runs from claiming the same change.
- Keeps Lovable Cloud as the source of truth and leaves app reads unchanged.
- Does nothing when either mirror switch is off.`,
    },
  });
});
