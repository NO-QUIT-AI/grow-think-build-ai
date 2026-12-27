// "Purani Version Wapas Lao" — version history for generated apps/websites.
//
// Versions live in memories.blueprint.studio_history (the same place Studio
// undo already used), so no DB migration is needed. Legacy entries are plain
// code strings; new entries carry an id + savedAt timestamp. Every save/edit
// pushes the PREVIOUS code as a version (free cap: last 10). Restoring a
// version first pushes the current code as a version, so restore is itself
// reversible — nothing is ever lost by tapping restore.

export type BuildVersion = { id: string; code: string; savedAt: string | null };

export const MAX_VERSIONS = 10;
export const MAX_VERSION_CHARS = 1_500_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Parse blueprint.studio_history (legacy strings + new objects), oldest first. */
export function parseVersions(blueprint: unknown): BuildVersion[] {
  if (!isRecord(blueprint)) return [];
  const raw = blueprint["studio_history"];
  if (!Array.isArray(raw)) return [];
  const out: BuildVersion[] = [];
  raw.forEach((entry, i) => {
    if (typeof entry === "string" && entry.trim()) {
      out.push({ id: `legacy-${i}`, code: entry, savedAt: null });
    } else if (isRecord(entry) && typeof entry.code === "string" && entry.code.trim()) {
      out.push({
        id: typeof entry.id === "string" && entry.id ? entry.id : `legacy-${i}`,
        code: entry.code,
        savedAt: typeof entry.savedAt === "string" ? entry.savedAt : null,
      });
    }
  });
  return out;
}

/** Keep the newest versions within the free cap (count + total size). */
export function capVersions(versions: BuildVersion[], maxEntries = MAX_VERSIONS, maxChars = MAX_VERSION_CHARS): BuildVersion[] {
  const out = versions.slice(-maxEntries);
  while (out.length > 1 && out.reduce((n, v) => n + v.code.length, 0) > maxChars) out.shift();
  return out;
}

/**
 * Push `code` (the version being replaced) onto the history.
 * No-op for empty code or when it duplicates the newest entry.
 */
export function pushVersion(versions: BuildVersion[], code: string, now: Date, id: string): BuildVersion[] {
  if (!code.trim()) return capVersions(versions);
  if (versions.at(-1)?.code === code) return capVersions(versions);
  return capVersions([...versions, { id, code, savedAt: now.toISOString() }]);
}

/**
 * Plan a one-tap restore: returns the code to make current and the new
 * history. The current code is pushed as a version first (reversible).
 * The restored entry STAYS in the list — history accumulates toward the
 * last-10 cap instead of swap-style replacing one entry with another
 * (live self-test 2026-12-27: list forever showed a single entry).
 */
export function planRestore(
  versions: BuildVersion[],
  currentCode: string,
  versionId: string,
  now: Date,
  newId: string,
): { code: string; versions: BuildVersion[] } | null {
  const target = versions.find((v) => v.id === versionId);
  if (!target) return null;
  if (target.code === currentCode) return { code: currentCode, versions: capVersions(versions) };
  return { code: target.code, versions: pushVersion(versions, currentCode, now, newId) };
}

/** Metadata for the version list UI — never sends old code to the client. */
export function versionList(versions: BuildVersion[]): { id: string; savedAt: string | null; size: number }[] {
  return [...versions].reverse().map((v) => ({ id: v.id, savedAt: v.savedAt, size: v.code.length }));
}

const LOCALES: Record<string, string> = { en: "en-GB", ur: "en-GB", hi: "hi-IN", ar: "ar" };

/** Date/time label in the user's selected language; null for legacy entries. */
export function formatVersionDate(savedAt: string | null, lang: string): string | null {
  if (!savedAt) return null;
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(LOCALES[lang] ?? "en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
}
