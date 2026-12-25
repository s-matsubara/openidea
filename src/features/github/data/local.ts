/**
 * Local git work for pull requests: checkout (`gh pr checkout`), fetching what a diff
 * needs (`ghPrPrepareDiff`, cached per head / base commit) and opening a changed file in
 * the diff viewer (`vcs.openDiff`; `diff/` shows its review threads). Long operations run
 * one at a time and are shown in the tool window's banner (`useGhBusy`), cancellable.
 */
import { writeClipboardText } from "@/platform/clipboard";
import { Channel } from "@tauri-apps/api/core";
import { create } from "zustand";
import { withChain, type DiffData } from "@/features/vcs/diffInput";
import { executeAction } from "@/platform/actions";
import type { PrDiffRevisions, RequestId } from "@/platform/ipc";
import { call, commands, isCancelled, nextRequestId } from "@/platform/ipc";
import { openExternalUrl } from "@/platform/openUrl";
import { tx } from "@/platform/i18n";
import { notifications } from "@/workbench/contributions";
import { errorMessage, rest, repoPath } from "../api/client";
import type { GHCommitFile, GHPullRequest } from "../api/types";
import { loadPullRequestData } from "./pullRequest";
import { repositoryKey, needsRemoteDiff, connectedRoot, nameWithOwner, requireConnection } from "./repository";

/** The running operation (checkout, fetch for a diff) with its last output line. */
export const useGhBusy = create<{ busy: { title: string; line: string; request: RequestId } | null }>(() => ({
  busy: null,
}));

/**
 * Runs a cancellable, streaming gh / git operation; null when it failed, was cancelled or another one runs.
 * `title` shows in the banner while it runs, `failure` titles the error notification.
 */
export async function withBusy<T>(
  { title, failure }: { title: string; failure: string },
  run: (request: RequestId, out: Channel<string>) => Promise<T>,
): Promise<T | null> {
  if (useGhBusy.getState().busy) {
    notifications().notify({
      group: "vcs",
      level: "info",
      title: "Another GitHub operation is still running",
      key: "github-busy",
    });
    return null;
  }
  const request = nextRequestId();
  const out = new Channel<string>();
  out.onmessage = (line) => useGhBusy.setState((s) => (s.busy ? { busy: { ...s.busy, line } } : s));
  useGhBusy.setState({ busy: { title, line: "", request } });
  try {
    return await run(request, out);
  } catch (e) {
    if (cancelledRequest !== request && !isCancelled(e))
      notifications().notify({
        group: "vcs",
        level: "error",
        title: failure,
        body: errorMessage(e),
        key: "github-op",
      });
    return null;
  } finally {
    useGhBusy.setState({ busy: null });
  }
}

let cancelledRequest: RequestId | undefined;
export function cancelBusy() {
  const b = useGhBusy.getState().busy;
  if (b) {
    void commands.cancelRequest(b.request);
    cancelledRequest = b.request;
  }
}

export function localGitAvailable(root = connectedRoot()) {
  if (!needsRemoteDiff(root)) return true;
  notifications().notify({
    group: "vcs",
    level: "info",
    title: tx("This action requires a local Git checkout."),
    key: "github-local-git",
  });
  return false;
}

/** "Checkout Branch": fetches and checks out the pull request's branch (gh's local name) in `root`. */
export async function checkoutPullRequest(number: number, root: string | null = connectedRoot()): Promise<boolean> {
  if (!localGitAvailable(root)) return false;
  // The command resolves with nothing (`null`), which `withBusy` reports as a failure.
  const op = { title: tx`Checking out #${number}…`, failure: tx`Couldn't check out #${number}` };
  const done = await withBusy(op, async (r, out) => {
    await call(commands.ghPrCheckout(root, r, number, out));
    return true;
  });
  if (done === null) return false;
  notifications().notify({
    group: "vcs",
    level: "info",
    title: `Checked out pull request #${number}`,
    key: "github-checkout",
  });
  return true;
}

const diffCache = new Map<string, PrDiffRevisions>();

/** Fetches what the local repository lacks to diff `pr` (once per head / base commit). */
export async function prepareDiff(pr: GHPullRequest): Promise<PrDiffRevisions | null> {
  if (!localGitAvailable()) return null;
  const connection = requireConnection();
  const key =
    JSON.stringify([connection.root, connection.coordinates]) + `${pr.number}:${pr.headRefOid}:${pr.baseRefOid}`;
  const hit = diffCache.get(key);
  if (hit) return hit;
  const { coordinates, root } = requireConnection();
  const repo = nameWithOwner(coordinates);
  const op = { title: tx`Fetching #${pr.number}…`, failure: tx`Couldn't fetch #${pr.number}` };
  const revs = await withBusy(op, (r, out) =>
    call(commands.ghPrPrepareDiff(root, r, pr.number, pr.headRefOid, pr.baseRefOid, pr.baseRefName, repo, out)),
  );
  if (requireConnection() !== connection) return null;
  if (revs) diffCache.set(key, revs);
  return revs;
}

export function clearDiffCache() {
  diffCache.clear();
}

/** The diff context of a pull request's file (`diff/` shows its review there); `commit` for one commit's diff. */
export const PULL_REQUEST_DIFF = "github.pullRequest";

/**
 * `DiffData` for a changed file of `pr`: merge base ↔ head, its context (`PULL_REQUEST_DIFF`)
 * naming the pull request and the file.
 */
export function fileDiffData(
  pr: Pick<GHPullRequest, "number" | "baseRefName" | "headRefName">,
  file: Pick<GHCommitFile, "filename" | "status" | "previousFilename">,
  revs: PrDiffRevisions,
): DiffData {
  const root = revs.root;
  const changed = revs.files.find((f) => f.path === file.filename);
  const added = file.status === "added" || changed?.kind === "added";
  const deleted = file.status === "removed" || changed?.kind === "deleted";
  const oldPath = file.previousFilename ?? changed?.oldPath ?? null;
  const n = pr.number;
  const name = file.filename.slice(file.filename.lastIndexOf("/") + 1);
  return {
    path: `${root}/${file.filename}`,
    left: added
      ? { type: "text", text: "", label: tx("(does not exist)") }
      : {
          type: "rev",
          rev: revs.base,
          path: oldPath ? `${root}/${oldPath}` : undefined,
          label: `${pr.baseRefName} (${revs.base.slice(0, 8)})`,
        },
    right: deleted
      ? { type: "text", text: "", label: tx("(deleted)") }
      : { type: "rev", rev: revs.head, label: `#${n} ${pr.headRefName}` },
    title: `#${n}: ${name}`,
    context: { kind: PULL_REQUEST_DIFF, number: n, path: file.filename, commit: null },
  };
}

/** `files` sorted by their position in `order` (paths); files not listed keep their order, last. */
export function inOrder<F extends { filename: string }>(files: readonly F[], order: readonly string[] = []): F[] {
  if (!order.length) return [...files];
  const rank = new Map(order.map((p, i) => [p, i]));
  return [...files].sort((a, b) => (rank.get(a.filename) ?? rank.size) - (rank.get(b.filename) ?? rank.size));
}

// Standalone jj workspaces have no local Git revision reader. Fetch only the selected
// file, using immutable revisions so a push cannot mix two versions of a review.
export async function remoteFileDiff(
  pr: Pick<GHPullRequest, "number" | "baseRefName" | "headRefName" | "baseRefOid" | "headRefOid">,
  file: Pick<GHCommitFile, "filename" | "status" | "previousFilename">,
  commit?: string,
  request?: RequestId,
): Promise<DiffData> {
  const connection = requireConnection();
  const prefix = repoPath(connection.coordinates);
  const check = () => {
    if (
      requireConnection() !== connection ||
      (request !== undefined && (cancelledRequest === request || useGhBusy.getState().busy?.request !== request))
    )
      throw new Error(tx("GitHub repository changed."));
  };
  const head = commit ?? pr.headRefOid;
  const base = commit
    ? (await rest<{ parents: { sha: string }[] }>("GET", prefix + "/commits/" + encodeURIComponent(commit))).parents[0]
        ?.sha
    : (
        await rest<{ merge_base_commit?: { sha: string } }>(
          "GET",
          prefix + "/compare/" + encodeURIComponent(pr.baseRefOid) + "..." + encodeURIComponent(head),
        )
      ).merge_base_commit?.sha;
  check();
  if (!base && !(commit && file.status === "added")) throw new Error(tx("GitHub did not return a complete diff."));
  const data = fileDiffData(pr, file, { root: connection.root ?? "", base: base ?? "", head, files: [] });
  async function content(path: string, ref: string) {
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    const result = await rest<{ encoding: string; content: string }>(
      "GET",
      prefix + "/contents/" + encoded + "?ref=" + encodeURIComponent(ref),
    );
    check();
    if (result.encoding !== "base64" || typeof result.content !== "string")
      throw new Error(tx("GitHub did not return a complete diff."));
    const bytes = Uint8Array.from(atob(result.content), (c) => c.charCodeAt(0));
    if (bytes.includes(0)) throw new Error(tx("GitHub did not return a complete diff."));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }
  if (data.left.type === "rev")
    data.left = {
      type: "text",
      label: data.left.label ?? "",
      text: await content(file.previousFilename ?? file.filename, data.left.rev),
    };
  if (data.right.type === "rev")
    data.right = { type: "text", label: data.right.label ?? "", text: await content(file.filename, head) };
  data.context = {
    ...data.context!,
    commit: commit ?? null,
    repository: JSON.stringify([connection.root, repositoryKey(connection.coordinates)]),
  };
  return data;
}

export async function openRemoteDiff(
  pr: GHPullRequest,
  file: Pick<GHCommitFile, "filename" | "status" | "previousFilename">,
  commit?: string,
  opts: { line?: number; side?: "left" | "right"; preview?: boolean } = {},
) {
  const data = await withBusy(
    { title: tx`Fetching #${pr.number}…`, failure: tx`Couldn't fetch #${pr.number}` },
    (request) => remoteFileDiff(pr, file, commit, request),
  );
  if (data)
    await executeAction("vcs.openDiff", { ...data, line: opts.line, lineSide: opts.side, preview: opts.preview });
}

/**
 * Opens `path` of pull request `number` in the diff viewer (fetching what it needs first),
 * revealing the 0-based `line` of `side` (default right) when given (a review thread's line).
 * The pull request's other files follow in the chain (F7 past the last change), in `opts.order`'s
 * order (paths, e.g. the changes tree's) when given.
 */
export async function openPullRequestFileDiff(
  number: number,
  path: string,
  opts: { line?: number; side?: "left" | "right"; order?: readonly string[]; preview?: boolean } = {},
): Promise<void> {
  const connection = requireConnection();
  const [pr, files] = await Promise.all([
    loadPullRequestData(number, "details"),
    loadPullRequestData(number, "changes"),
  ]);
  if (requireConnection() !== connection) return;
  const file = files.find((f) => f.filename === path) ?? {
    filename: path,
    status: "modified" as const,
    previousFilename: null,
  };
  if (needsRemoteDiff()) return openRemoteDiff(pr, file, undefined, opts);
  const revs = await prepareDiff(pr);
  if (!revs) return;
  const known = files.some((f) => f.filename === path) ? files : [...files, file];
  const all = inOrder(known, opts.order);
  const data = withChain(
    all.map((f) => fileDiffData(pr, f, revs)),
    all.findIndex((f) => f.filename === path),
  );
  const target = opts.line == null ? data : { ...data, line: opts.line, lineSide: opts.side };
  await executeAction("vcs.openDiff", opts.preview ? { ...target, preview: true } : target);
}

/** "View Pull Request in Browser" and other links. */
export function openInBrowser(url: string): Promise<void> {
  return openExternalUrl(url);
}

/** "Copy Pull Request URL". */
export async function copyUrl(url: string): Promise<void> {
  await writeClipboardText(url);
}

/**
 * "Open in Worktree": fetches the pull request's head, adds the worktree
 * `<repository root>_PR_<n>` on it (detached) and opens it in a new window.
 */
export async function openInWorktree(number: number): Promise<void> {
  if (!localGitAvailable()) return;
  const pr = await loadPullRequestData(number, "details");
  const revs = await prepareDiff(pr);
  if (!revs) return;
  const path = `${String(revs.root).replace(/[\\/]+$/, "")}_PR_${number}`;
  const op = {
    title: tx`Creating worktree for #${number}…`,
    failure: tx`Couldn't create the worktree for #${number}`,
  };
  const added = await withBusy(op, async () => {
    await call(commands.vcsAddWorktree(revs.root, path, pr.headRefOid, null, null, null));
    return true;
  });
  if (added) await executeAction("file.openInNewWindow", path);
}
