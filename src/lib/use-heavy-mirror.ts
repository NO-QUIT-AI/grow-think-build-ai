import { useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { mirrorHeavyChangeFn } from "./heavy-mirror.functions";
import type { HeavyMirrorInput } from "./heavy-mirror";

export function useHeavyMirror() {
  const mirror = useServerFn(mirrorHeavyChangeFn);
  return useCallback((input: HeavyMirrorInput) => {
    void mirror({ data: input }).catch(() => {
      console.warn("[external-mirror] Mirror request unavailable; primary save is unchanged.");
    });
  }, [mirror]);
}
