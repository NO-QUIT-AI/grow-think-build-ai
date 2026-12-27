import type { SupabaseClient } from "@supabase/supabase-js";
import { tool } from "ai";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { applyProjectLogo } from "./project-logo";
import { applyProjectImage } from "./project-image";
import { assertEditBase, validateStudioCode } from "./studio-edit";
import { parseVersions, pushVersion } from "./version-history";
import { BUILD_CHUNK_CHARS, createChunkAssembler } from "./build-chunks";

type Client = SupabaseClient<Database>;
export async function studioMemory(sb: Client, userId: string, id: string) {
  const { data, error } = await sb.from("memories").select("id,user_id,prompt,project_type,code,summary,blueprint,version").eq("id", id).eq("user_id", userId).single();
  if (error || !data) throw new Error("Studio file not found.");
  if (data.project_type !== "website") throw new Error("Open a website file in Studio first.");
  return data;
}

export async function saveStudioFile(sb: Client, userId: string, id: string, content: string, expected: string, undo = false) {
  const memory = await studioMemory(sb, userId, id);
  assertEditBase(memory.code, expected);
  const blueprint = memory.blueprint && typeof memory.blueprint === "object" && !Array.isArray(memory.blueprint) ? memory.blueprint : {};
  // Version history: every save/edit keeps the previous code as a timestamped
  // version (last 10) for "Purani Version Wapas Lao"; undo pops the newest.
  let history = parseVersions(blueprint);
  const next = undo ? history.at(-1)?.code : content;
  if (next === undefined) throw new Error("No previous file version.");
  const invalid = validateStudioCode(next);
  if (invalid) throw new Error(invalid);
  if (undo) history = history.slice(0, -1);
  else if (next !== memory.code) history = pushVersion(history, memory.code, new Date(), crypto.randomUUID());
  const { data, error } = await sb.from("memories").update({
    code: next, version: memory.version + 1,
    blueprint: { ...blueprint, html: next, studio_history: history } as unknown as { [key: string]: Json },
  }).eq("id", id).eq("user_id", userId).eq("version", memory.version).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("File changed. Reload before applying.");
  const { getRequest } = await import("@tanstack/react-start/server");
  const { scheduleHeavyMirror } = await import("./heavy-mirror.server");
  scheduleHeavyMirror(getRequest(), sb, userId, { table: "memories", operation: "upsert", ids: [id] });
  // Mirror the same file through the existing Genesis writer for owners, without exposing owner tools to other users.
  try {
    const { data: owner } = await sb.rpc("is_owner", { _uid: userId });
    if (owner) {
      const { writeGenesisFile } = await import("./genesis-tools.server");
      await writeGenesisFile(`studio-${id}`, "index.html", next);
    }
    const { r2 } = await import("./r2.server");
    const { client, base } = r2();
    const response = await client.fetch(`${base}/builds/${userId}/${id}.html`, { method: "PUT", body: next, headers: { "content-type": "text/html; charset=utf-8" } });
    if (!response.ok) throw new Error(`R2 ${response.status}`);
  } catch { console.warn("[studio] File saved; R2 mirror pending"); }
  return { saved: true, memoryId: id, code: next, canUndo: history.length > 0 };
}

export function studioFileTools(sb: Client, userId: string, activeId?: string, expectedBase?: string, chunks = createChunkAssembler(300_000), projectLogo?: string, projectImage?: string) {
  let base = expectedBase;
  return {
    file_edit: tool({
      description: `Edit the active Studio index.html with the complete edited file. Files over ${BUILD_CHUNK_CHARS} characters: send in order as part 1, 2, 3… (done:false) and the final part with done:true; parts join exactly, so continue from the last character. Returns memoryId for opening Studio. Preserves persistent file_undo history.`,
      inputSchema: z.object({ memoryId: z.string().uuid().nullable(), content: z.string().min(1).max(300_000), part: z.number().int().min(1).max(40).optional(), done: z.boolean().optional() }),
      execute: async ({ memoryId, content: chunk, part, done }) => {
        const id = memoryId ?? activeId;
        if (!id) return { error: "No active file. Create it with build_website first." };
        const joined = chunks.add(`edit:${id}`, chunk, part ?? 1, done ?? true);
        if ("error" in joined) return { error: joined.error };
        if (!joined.complete) return { received: joined.received, totalChars: joined.totalChars, next: `Call file_edit now with part ${joined.nextPart}, continuing exactly from the last character. Do not reply to the user yet.` };
        const content = applyProjectImage(applyProjectLogo(joined.content, projectLogo), projectImage);
        if (content.trim().length < 30) return { error: "Edited file was empty; send the complete file." };
        try {
          const memory = await studioMemory(sb, userId, id);
          const saved = await saveStudioFile(sb, userId, id, content, id === activeId && base !== undefined ? base : memory.code);
          if (id === activeId) base = saved.code;
          return saved;
        } catch (e) { return { error: e instanceof Error ? e.message : "Edit failed" }; }
      },
    }),
    file_undo: tool({
      description: "Restore the previous saved Studio file version.",
      inputSchema: z.object({ memoryId: z.string().uuid().nullable() }),
      execute: async ({ memoryId }) => {
        const id = memoryId ?? activeId;
        if (!id) return { error: "No active Studio file" };
        try {
          const memory = await studioMemory(sb, userId, id);
          return await saveStudioFile(sb, userId, id, "", memory.code, true);
        } catch (e) { return { error: e instanceof Error ? e.message : "Undo failed" }; }
      },
    }),
  };
}