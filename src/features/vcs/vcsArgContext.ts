/**
 * The version control system an action acts on, from its argument: in a project with Git
 * and Subversion roots, a menu on a Git file (or a Git commit in the log) offers Git's
 * actions even while a Subversion root is selected, and the other way round.
 */
import type { ContextKeys } from "@/platform/context";
import { registerArgContext } from "@/platform/actions";
import { isGitActionArgument } from "@/workbench/gitActions";
import { rootOf } from "./model";
import { commitRepo } from "./multiRoot";
import { provideVcsScope } from "@/workbench/contributions";
import { focusRepo, selectRepo, useVcs } from "./store";

function targetRoot(path: string, roots: readonly string[]) {
  return useVcs.getState().kinds[path] === "jj" ? path : rootOf(path, roots);
}

/** The roots `arg` names: paths, commits of a repository, or a `{ path | repo | root }` target. */
function rootsOf(arg: unknown, roots: readonly string[]): (string | null)[] {
  if (Array.isArray(arg)) return arg.flatMap((item) => rootsOf(item, roots));
  if (typeof arg === "string")
    return arg.startsWith("/") || /^[A-Za-z]:[\\/]/.test(arg) ? [targetRoot(arg, roots)] : [];
  if (!arg || typeof arg !== "object") return [];
  if (isGitActionArgument(arg)) return arg.gitAction.repositories.filter((repo) => roots.includes(repo));
  const o = arg as Record<string, unknown>;
  if ("summary" in o && "id" in o) {
    const repo = commitRepo(o as never);
    return repo ? [repo] : [];
  }
  for (const key of ["repo", "root", "path"] as const) {
    if (typeof o[key] === "string")
      return [key !== "path" && roots.includes(o[key]) ? o[key] : targetRoot(o[key], roots)];
  }
  if ("commit" in o) return rootsOf(o.commit, roots);
  if ("commits" in o) return rootsOf(o.commits, roots);
  return [];
}

/** `vcsKind` of what `arg` acts on, when all of it is in roots of one system. */
export function vcsArgContext(arg: unknown): Partial<ContextKeys> | null {
  const { roots: active, kinds, jjRoots } = useVcs.getState();
  const roots = [...active, ...jjRoots.map((r) => r.root)];
  if (!jjRoots.length && roots.length < 2) return null;
  const found = rootsOf(arg, roots).filter((r): r is string => !!r);
  if (!found.length) return null;
  const systems = new Set(found.map((r) => kinds[r] ?? "git"));
  if (systems.size !== 1) return systems.has("jj") ? { vcsKind: "mixed", vcsAnyGit: false } : null;
  const [kind] = systems;
  return {
    vcsKind: kind!,
    ...(kind === "git" && { vcsAnyGit: true }),
    ...(kind === "jj" && { vcsAnyGit: false, vcsJjPath: true }),
  };
}

export function installVcsArgContext(): () => void {
  const offContext = registerArgContext(vcsArgContext);
  const offScope = provideVcsScope(scopeOf);
  return () => {
    offScope();
    offContext();
  };
}

/**
 * A repository-wide row of a file's menu (Push…, Branches…, Cleanup) acts on the file's
 * repository: it is selected first, when the project has several and another is selected.
 */
function scopeOf(paths: readonly string[]): (() => Promise<void>) | undefined {
  const { roots: active, repo, kinds, jjRoots } = useVcs.getState();
  const roots = [...active, ...jjRoots.map((r) => r.root)];
  // Files of several repositories: no one repository to act on.
  const found = new Set(rootsOf([...paths], roots));
  const [root] = found;
  if (roots.length < 2 || found.size !== 1 || !root || root === repo || kinds[root] === "jj") return undefined;
  // Git's rows (Push…, Branches…) need its branches; another system's (Cleanup, Relocate…) only
  // the selection, not a server round trip that could fail first.
  return () => ((kinds[root] ?? "git") === "git" ? focusRepo(root) : selectRepo(root));
}
