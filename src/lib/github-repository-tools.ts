import { tool } from "ai";
import { z } from "zod";
import { updatePath } from "./self-update-rules";

export function githubRepositoryTools(actions: {
  list: () => Promise<unknown>;
  create: (input: { path: string; content: string; message: string }) => Promise<unknown>;
}) {
  const list = tool({
    description: "List ALL paths in the selected GitHub repository at one pinned commit in one tool call, including nested directories. Returns names, types and SHAs, not file contents or secrets. Never silently truncates.",
    inputSchema: z.object({}), execute: () => actions.list(),
  });
  const create = tool({
    description: "Prepare an exact new GitHub file without reading or depending on an old file. Validates absence and safe parent paths at a pinned commit. Saves immutable Before/After for user review; NO GitHub write yet. Existing paths are rejected; use github_read_file and the edit proposal tool instead. User clicks Approve & Push New Branch; Main requires its own separate approval.",
    inputSchema: z.object({ path: updatePath, content: z.string().min(1).max(250000), message: z.string().trim().min(5).max(6000) }),
    execute: input => actions.create(input),
  });
  return { read_tree: list, list_repo_files: list, write_file: create, create_file: create };
}