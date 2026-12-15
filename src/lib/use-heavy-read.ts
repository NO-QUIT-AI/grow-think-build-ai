import { useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { readHeavyExternalFn } from "./heavy-read.functions";
import { externalReadHintKey, type HeavyReadInput } from "./heavy-read";

export function setExternalReadHint(userId: string, on: boolean) {
  try {
    if (on) window.localStorage.setItem(externalReadHintKey(userId), "1");
    else window.localStorage.removeItem(externalReadHintKey(userId));
  } catch { /* storage unavailable: reads simply stay on Lovable Cloud */ }
}

function hasHint(userId: string) {
  try { return window.localStorage.getItem(externalReadHintKey(userId)) === "1"; } catch { return false; }
}

/**
 * Returns rows from the owner's Supabase copy only while the owner test switch is on.
 * Returns null in every other case, and the caller then reads Lovable Cloud as before.
 */
export function useExternalRead(userId: string) {
  const read = useServerFn(readHeavyExternalFn);
  return useCallback(async <T,>(kind: HeavyReadInput["kind"], conversationId?: string): Promise<T[] | null> => {
    if (!hasHint(userId)) return null;
    try {
      const result = await read({ data: conversationId ? { kind, conversationId } : { kind } });
      if (result.source !== "external") {
        if (result.reason === "switch-off" || result.reason === "not-owner") setExternalReadHint(userId, false);
        return null;
      }
      return JSON.parse(result.json) as T[];
    } catch {
      return null;
    }
  }, [read, userId]);
}
