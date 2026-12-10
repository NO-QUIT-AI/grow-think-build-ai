import { tool } from "ai";
import { z } from "zod";
import { updatePath } from "./self-update-rules";

export function githubRepositoryTools(actions: {
  list: () => Promise<unknown>;
  create: (input: { path: string; content: string; message: string }) => Promise<unknown>;
  commit?: (previewId: string) => Promise<unknown>;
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
  const tools = { read_tree: list, list_repo_files: list, write_file: create, create_file: create };
  if (!actions.commit) return tools;
  const commit = actions.commit;
  return { ...tools, github_commit: tool({
    description: "Owner-authorized autosave of an immutable repository proposal AFTER independent review. Server verifies owner, selected repo, fresh base SHA, safe paths, one-use pending state and generated NEW non-Main branch. Never updates existing branches, Main, merges or deploys. Pass only the saved previewId; content and branch cannot be changed here. Main still needs a separate user click.",
    inputSchema: z.object({ previewId: z.string().uuid() }), execute: ({ previewId }) => commit(previewId),
  }) };
}