import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { githubRepositoryTools } from "./github-repository-tools";
import { assertBranchAutosave, materializeUpdateChanges, updatePath } from "./self-update-rules";
const options = { toolCallId: "test", messages: [], context: {} };
describe("owner repository tool registry", () => {
  it("registers both complete-list aliases and calls the same scoped listing", async () => {
    let calls = 0;
    const tools = githubRepositoryTools({ list: async () => { calls++; return { files: ["src/styles.css"], complete: true }; }, create: async () => null });
    assert.deepEqual(await tools.read_tree.execute?.({}, options), { files: ["src/styles.css"], complete: true });
    assert.deepEqual(await tools.list_repo_files.execute?.({}, options), { files: ["src/styles.css"], complete: true });
    assert.equal(calls, 2);
  });
  it("creates exact new-file proposals without an existing-file reader", async () => {
    const input = { path: "src/styles.css", content: "@import 'tailwindcss';", message: "Restore the missing styles file" };
    const tools = githubRepositoryTools({ list: async () => null, create: async received => {
      assert.deepEqual(received, input);
      return materializeUpdateChanges([{ path: received.path, after: received.content }], [], []);
    } });
    const expected = [{ path: input.path, before: "", after: input.content, sha: null }];
    assert.deepEqual(await tools.create_file.execute?.(input, options), expected);
    assert.deepEqual(await tools.write_file.execute?.(input, options), expected);
  });
  it("does not allow create_file to overwrite an unread existing path", () => {
    assert.throws(() => materializeUpdateChanges([{ path: "src/styles.css", after: "new" }], [], [{ path: "src/styles.css", type: "blob", mode: "100644", sha: "old" }]), /read before editing/);
    assert.equal(updatePath.safeParse(".env").success, false);
  });
  it("exposes github_commit only with the owner autosave action", async () => {
    const actions = { list: async () => null, create: async () => null };
    assert.equal("github_commit" in githubRepositoryTools(actions), false);
    const tools = githubRepositoryTools({ ...actions, commit: async id => ({ previewId: id, verified: true }) });
    const id = "00000000-0000-4000-8000-000000000001";
    assert.ok("github_commit" in tools && tools.github_commit);
    if (!("github_commit" in tools) || !tools.github_commit) throw new Error("Missing owner commit tool");
    assert.deepEqual(await tools.github_commit.execute?.({ previewId: id }, options), { previewId: id, verified: true });
  });
});
describe("verified branch autosave authorization", () => {
  const branch = "noquit-ai/update-00000000-0000-4000-8000-000000000001";
  it("allows reviewed owner changes to a verified new non-Main branch without a click", () => {
    assert.doesNotThrow(() => assertBranchAutosave(true, true, "main", branch));
  });
  it("never authorizes Main or the original branch", () => {
    for (const target of ["main", "Main", "master", branch]) assert.throws(() => assertBranchAutosave(true, true, target, target));
    assert.throws(() => assertBranchAutosave(true, true, "main", "unverified"));
  });
  it("rejects unreviewed changes", () => {
    assert.throws(() => assertBranchAutosave(true, false, "main", branch), /review/);
  });
  it("rejects non-owner autosaves", () => {
    assert.throws(() => assertBranchAutosave(false, true, "main", branch), /owner/);
  });
});