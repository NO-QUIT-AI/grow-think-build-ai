export type RepositoryEntry = { path: string; type: string; mode: string; sha: string; size?: number };
type Tree = { tree: RepositoryEntry[]; truncated: boolean };

// GitHub's recursive tree response may truncate; never label partial data complete.
export async function completeRepositoryTree(request: (path: string) => Promise<unknown>, repo: string, sha: string): Promise<RepositoryEntry[]> {
  const tree = await request(`/repos/${repo}/git/trees/${sha}?recursive=1`) as Tree;
  if (!tree.truncated) return tree.tree;
  const entries: RepositoryEntry[] = [];
  const queue = [{ sha, prefix: "" }];
  for (let index = 0; index < queue.length; index++) {
    const directory = queue[index];
    if (!directory) throw new Error("Repository directory unavailable.");
    const subtree = await request(`/repos/${repo}/git/trees/${directory.sha}`) as Tree;
    if (subtree.truncated) throw new Error("GitHub returned an incomplete directory; no complete file list available.");
    for (const entry of subtree.tree) {
      const path = directory.prefix + entry.path;
      entries.push({ ...entry, path });
      if (entry.type === "tree") queue.push({ sha: entry.sha, prefix: path + "/" });
    }
  }
  return entries;
}