import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { completeRepositoryTree } from "./github-repository-tree";
describe("complete repository file listing", () => {
  it("returns nested files from a single complete recursive read", async () => {
    const paths: string[] = [];
    const entries = [{ path: "src/styles.css", type: "blob", mode: "100644", sha: "css" }];
    const result = await completeRepositoryTree(async path => { paths.push(path); return { tree: entries, truncated: false }; }, "owner/repo", "pinned");
    assert.deepEqual(result, entries);
    assert.deepEqual(paths, ["/repos/owner/repo/git/trees/pinned?recursive=1"]);
  });
  it("walks all directories when GitHub truncates the recursive tree", async () => {
    const result = await completeRepositoryTree(async path => {
      if (path.includes("?recursive")) return { tree: [], truncated: true };
      if (path.endsWith("/pinned")) return { tree: [{ path: "src", type: "tree", mode: "040000", sha: "dir" }], truncated: false };
      assert.equal(path, "/repos/owner/repo/git/trees/dir");
      return { tree: [{ path: "styles.css", type: "blob", mode: "100644", sha: "css" }], truncated: false };
    }, "owner/repo", "pinned");
    assert.equal(result.find(entry => entry.type === "blob")?.path, "src/styles.css");
  });
  it("fails instead of claiming an incomplete directory is complete", async () => {
    await assert.rejects(completeRepositoryTree(async () => ({ tree: [], truncated: true }), "owner/repo", "pinned"), /incomplete directory/);
  });
});