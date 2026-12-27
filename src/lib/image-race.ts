/**
 * Staggered free-image race (owner rule, 2026-12-27):
 *   t=0s   Pollinations starts.
 *   t=25s  if no image yet, our own API call starts in parallel.
 *   t=47s  if still no image, a free fallback image starts too.
 * First successful image wins; the losers are aborted/ignored, so the user
 * is never stuck waiting on one slow provider. If an attempt fails early,
 * the next attempt starts immediately instead of waiting for its slot.
 * Free providers only — this never triggers a paid call.
 */
export const IMAGE_RACE_OUR_API_MS = 25_000;
export const IMAGE_RACE_FREE_FALLBACK_MS = 47_000;
/** Hard cap so a hung provider can never stall the build forever. */
export const IMAGE_RACE_MAX_MS = 90_000;

export type ImageRaceAttempt<T> = {
  /** Provider label, returned with the winning result. */
  provider: string;
  /** Start delay from race start, in milliseconds. */
  delayMs: number;
  /** Run the attempt; must honour the abort signal when a rival wins. */
  run: (signal: AbortSignal) => Promise<T>;
};

export type ImageRaceTimers = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const realTimers: ImageRaceTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Race staggered attempts; resolves with the first success, or null when
 * every attempt failed / the hard cap was reached. Never rejects.
 */
export function staggeredImageRace<T>(
  attempts: ImageRaceAttempt<T>[],
  options: { maxMs?: number; timers?: ImageRaceTimers } = {},
): Promise<{ value: T; provider: string } | null> {
  const timers = options.timers ?? realTimers;
  const maxMs = options.maxMs ?? IMAGE_RACE_MAX_MS;
  if (attempts.length === 0) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    let started = 0;
    let failed = 0;
    const controllers: AbortController[] = [];
    const handles: unknown[] = [];

    const finish = (result: { value: T; provider: string } | null) => {
      if (settled) return;
      settled = true;
      for (const handle of handles) timers.clearTimeout(handle);
      // Cancel/ignore every loser still in flight.
      for (const controller of controllers) controller.abort();
      resolve(result);
    };

    const start = (index: number) => {
      if (settled || index >= attempts.length) return;
      const attempt = attempts[index]!;
      started += 1;
      const controller = new AbortController();
      controllers.push(controller);
      let outcome: Promise<T>;
      try {
        outcome = Promise.resolve(attempt.run(controller.signal));
      } catch (error) {
        outcome = Promise.reject(error);
      }
      outcome.then(
        (value) => finish({ value, provider: attempt.provider }),
        () => {
          if (settled) return;
          failed += 1;
          // A failed attempt frees its slot: start the next provider now
          // instead of waiting for its scheduled delay.
          if (started < attempts.length) start(started);
          else if (failed >= attempts.length) finish(null);
        },
      );
    };

    attempts.forEach((attempt, index) => {
      if (attempt.delayMs <= 0) start(index);
      else handles.push(timers.setTimeout(() => start(index), attempt.delayMs));
    });
    handles.push(timers.setTimeout(() => finish(null), maxMs));
  });
}
