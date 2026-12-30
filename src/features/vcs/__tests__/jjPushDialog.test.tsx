import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { JjPushDialog } from "../JjPushDialog";
import { showContextualPushDialog } from "../jjActions";
import { showPushDialog } from "../remoteUi";
import { setContext } from "@/platform/context";
import { useVcs } from "../store";
const dialogs = vi.fn();
vi.mock("../dialogs", async (original) => ({
  ...(await original<typeof import("../dialogs")>()),
  openDialog: (...args: unknown[]) => dialogs(...args),
}));
const options = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
const historyFiles = vi.fn();
const historyFileDiff = vi.fn();
vi.mock("@/platform/ipc", async (original) => {
  const real = await original<typeof import("@/platform/ipc")>();
  return {
    ...real,
    commands: {
      ...real.commands,
      vcsJjPushOptions: (...a: unknown[]) => options(...a),
      vcsJjPush: (...a: unknown[]) => push(...a),
      vcsJjHistoryFiles: (...a: unknown[]) => historyFiles(...a),
      vcsJjHistoryFileDiff: (...a: unknown[]) => historyFileDiff(...a),
      vcsCommitFiles: () => Promise.resolve(ok([])),
      vcsCommitsChanges: () => Promise.resolve(ok([])),
      vcsHasHook: () => Promise.resolve(ok(false)),
      cancelRequest: () => Promise.resolve(ok(null)),
      vcsBranches: () => Promise.resolve(ok([{ name: "main", remote: false, current: true, upstream: "origin/main" }])),
      vcsPushTargetChoices: () => Promise.resolve(ok({ branch: "main", destinations: [], destination: null })),
      vcsInspectPush: () =>
        Promise.resolve(
          ok({ state: "ready", localTip: "git-id", remoteTip: "base", remoteChecked: true, remoteCommits: 0 }),
        ),
      vcsRemotes: () => Promise.resolve(ok([{ name: "origin" }])),
      vcsLog: () =>
        Promise.resolve(
          ok([
            {
              id: "git-id",
              shortId: "git-id",
              parents: [],
              summary: "Git outgoing subject",
              message: "Git outgoing subject\n\nGit outgoing details",
              author: "Git Author",
              email: "git@example.com",
              timeMs: 0,
              refs: [],
            },
          ]),
        ),
    },
  };
});
vi.mock("../store", async (original) => ({
  ...(await original<typeof import("../store")>()),
  refreshNow: () => refresh(),
}));
// Keep selector interaction independent of the custom popup's keyboard implementation.
vi.mock("@/ui", async (original) => ({
  ...(await original<typeof import("@/ui")>()),
  Select: ({
    options,
    onChange,
    value,
    ...props
  }: {
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    value: string;
    disabled?: boolean;
    "aria-label"?: string;
  }) => (
    <select {...props} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" />
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));
const ok = (data: unknown) => ({ status: "ok", data });
const root = (path: string) => ({
  root: path,
  branchRoot: path,
  kind: "jj" as const,
  unavailableReason: null,
  workingCopy: null,
  operation: null,
  head: null,
  headCommit: null,
});

const preview = (token = "review-token", summary = "reviewed outgoing refs") => ({
  summary,
  token,
  commits: [
    { id: "abcdef123456", description: "Relevant subject", author: "Author", email: "a@example.com", timeMs: "0" },
    {
      id: "fedcba654321",
      description: "Other subject\n\nFull description",
      author: "Other",
      email: "b@example.com",
      timeMs: "0",
    },
  ],
});
beforeEach(() => {
  options
    .mockReset()
    .mockResolvedValue(ok({ bookmarks: ["feature", "other"], tags: ["v1", "v2"], remotes: ["origin", "other"] }));
  push.mockReset().mockImplementation(() => Promise.resolve(ok(preview())));
  refresh.mockReset().mockResolvedValue(undefined);
  historyFiles.mockReset().mockResolvedValue(ok([]));
  historyFileDiff.mockReset();
  useVcs.setState({ root: "/project", repo: null, remoteBusy: null, jjRoots: [root("/jj")] });
});
async function chooseBookmark(name = "feature") {
  await screen.findByRole("option", { name: "feature" });
  fireEvent.change(screen.getByLabelText("Bookmark to push"), { target: { value: name } });
}
it("auto-loads preview on the Git Push layout with no single-root selector or Review button", async () => {
  const close = vi.fn();
  render(<JjPushDialog onClose={close} />);
  expect(screen.queryByLabelText("Jujutsu repository")).toBeNull();
  expect(screen.queryByRole("button", { name: "Review Push" })).toBeNull();
  expect(screen.getByRole("button", { name: "Push" })).toBeDisabled();
  await chooseBookmark();
  await screen.findByLabelText("Outgoing references");
  const list = screen.getByRole("listbox", { name: "Selected reference history" });
  expect(within(list).getByText("Relevant subject")).toBeInTheDocument();
  const details = screen.getByRole("region", { name: "Commit details" });
  expect(details).toHaveTextContent("Relevant subject");
  fireEvent.keyDown(list, { key: "ArrowDown" });
  expect(details).toHaveTextContent("Full description");
  expect(screen.getByText(/Selected reference history \(up to 100 commits\)/)).toBeInTheDocument();
  expect(push).toHaveBeenLastCalledWith("/jj", {
    bookmarks: ["feature"],
    tags: [],
    allTags: false,
    remote: "origin",
    review: null,
  });
  act(() => useVcs.setState({ repo: "/elsewhere" }));
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(push).toHaveBeenLastCalledWith("/jj", {
    bookmarks: ["feature"],
    tags: [],
    allTags: false,
    remote: "origin",
    review: "review-token",
  });
});
it("shows the selected commit's files and diff below the history splitter", async () => {
  const file = (relPath: string) => ({
    path: `/jj/${relPath}`,
    relPath,
    staged: null,
    unstaged: "modified",
    renamedFrom: null,
  });
  let finish!: (value: unknown) => void;
  historyFiles
    .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    .mockResolvedValueOnce(ok([file("src/selected.txt")]));
  historyFileDiff.mockResolvedValueOnce(
    ok({ before: "before", after: "after", beforeLabel: "Parent", afterLabel: "Selected commit" }),
  );

  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  const list = await screen.findByRole("listbox", { name: "Selected reference history" });
  expect(screen.getByRole("separator", { name: "" }).getAttribute("aria-controls")).toMatch(/-commits$/);
  await waitFor(() => expect(historyFiles).toHaveBeenCalledWith("/jj", "abcdef123456"));

  fireEvent.keyDown(list, { key: "ArrowDown" });
  const selected = await screen.findByText("selected.txt");
  expect(historyFiles).toHaveBeenLastCalledWith("/jj", "fedcba654321");
  await act(async () => finish(ok([file("old.txt")])));
  expect(screen.queryByText("old.txt")).not.toBeInTheDocument();

  fireEvent.mouseDown(selected);
  await waitFor(() => expect(historyFileDiff).toHaveBeenCalledWith("/jj", "/jj/src/selected.txt", "fedcba654321"));
  expect(await screen.findByText("Selected commit", {}, { timeout: 5000 })).toBeInTheDocument();
});

it("supports tag-only and combined selections independently", async () => {
  render(<JjPushDialog onClose={vi.fn()} />);
  await screen.findByRole("option", { name: "v1" });
  fireEvent.click(screen.getByRole("checkbox", { name: "Push tags:" }));
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: [],
      tags: [],
      allTags: true,
      remote: "origin",
      review: null,
    }),
  );
  fireEvent.change(screen.getByLabelText("Tags to push"), { target: { value: "tag:v1" } });
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: [],
      tags: ["v1"],
      allTags: false,
      remote: "origin",
      review: null,
    }),
  );
  await screen.findByLabelText("Outgoing references");
  await chooseBookmark();
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: ["feature"],
      tags: ["v1"],
      allTags: false,
      remote: "origin",
      review: null,
    }),
  );
  await screen.findByLabelText("Outgoing references");
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: ["feature"],
      tags: ["v1"],
      allTags: false,
      remote: "origin",
      review: "review-token",
    }),
  );
});
it.each(["bookmark", "remote", "tag"])("discards stale asynchronous preview when %s changes", async (kind) => {
  let finish!: (value: unknown) => void;
  push.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  if (kind === "bookmark") fireEvent.change(screen.getByLabelText("Bookmark to push"), { target: { value: "other" } });
  if (kind === "remote") fireEvent.change(screen.getByLabelText("Remote"), { target: { value: "other" } });
  if (kind === "tag") {
    fireEvent.click(screen.getByRole("checkbox", { name: "Push tags:" }));
    fireEvent.change(screen.getByLabelText("Tags to push"), { target: { value: "tag:v2" } });
  }
  await screen.findByLabelText("Outgoing references");
  await act(async () => finish(ok(preview("stale-token", "obsolete preview"))));
  expect(screen.queryByText("obsolete preview")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  await waitFor(() => expect(push.mock.calls.at(-1)?.[1].review).toBe("review-token"));
});
it.each(["root", "project"])("drops stale preview on %s change", async (kind) => {
  let finish!: (value: unknown) => void;
  push.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  useVcs.setState({ jjRoots: [root("/jj"), root("/second")] });
  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  if (kind === "root") fireEvent.change(screen.getByLabelText("Jujutsu repository"), { target: { value: "/second" } });
  else act(() => useVcs.setState({ root: "/new", jjRoots: [root("/new")] }));
  await act(async () => finish(ok(preview("stale-token", "obsolete preview"))));
  expect(screen.queryByLabelText("Outgoing references")).toBeNull();
  expect(screen.queryByText("obsolete preview")).toBeNull();
  expect(push).toHaveBeenCalledOnce();
});
it("reloads stale preview after execution error without retrying Push", async () => {
  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  await screen.findByLabelText("Outgoing references");
  push.mockRejectedValueOnce(new Error("Push changed; refresh and review again"));
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Push changed");
  await waitFor(() => expect(push).toHaveBeenCalledTimes(3));
  expect(push.mock.calls[2]![1].review).toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: "Push" })).not.toBeDisabled());
  expect(screen.getByRole("alert")).toHaveTextContent("Push changed");
});
it("routes jj generic Push and retains explicit Git targets, header, commit rows and footer", async () => {
  dialogs.mockReset();
  useVcs.setState({
    available: true,
    roots: ["/git"],
    repo: "/git",
    branch: { head: "main", headCommit: null, upstream: "origin/main", ahead: 1, behind: 0, operation: null },
    branches: [],
  });
  setContext("vcsJjPath", true);
  await showContextualPushDialog();
  expect(dialogs.mock.calls.at(-1)![0](() => {}).type).toBe(JjPushDialog);
  await showPushDialog({ branch: "main" });
  const git = dialogs.mock.calls.at(-1)![0](() => {});
  expect(git.type).not.toBe(JjPushDialog);
  render(git);
  expect((await screen.findAllByText("Git outgoing subject")).length).toBeGreaterThan(0);
  expect(screen.getByLabelText("Target branch")).toHaveValue("main");
  expect(screen.getByRole("checkbox", { name: "Force (with lease)" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Push tags:" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Push" })).not.toBeDisabled();
  setContext("vcsJjPath", false);
  await showContextualPushDialog();
  expect(dialogs.mock.calls.at(-1)![0](() => {}).type).not.toBe(JjPushDialog);
  useVcs.setState({ available: false, roots: [] });
  await showContextualPushDialog();
  expect(dialogs.mock.calls.at(-1)![0](() => {}).type).toBe(JjPushDialog);
});

it("defaults tags to All while off, and keeps a literal all tag distinct", async () => {
  options.mockResolvedValueOnce(ok({ bookmarks: ["feature"], tags: ["all", "v1"], remotes: ["origin"] }));
  render(<JjPushDialog onClose={vi.fn()} />);
  await screen.findByRole("option", { name: "feature" });
  expect(screen.getByRole("checkbox", { name: "Push tags:" })).not.toBeChecked();
  expect(screen.getByLabelText("Tags to push")).toHaveValue("all");
  expect(screen.queryByLabelText("Remote")).toBeNull();
  expect(push).not.toHaveBeenCalled();
  await chooseBookmark();
  await screen.findByLabelText("Outgoing references");
  fireEvent.click(screen.getByRole("checkbox", { name: "Push tags:" }));
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: ["feature"],
      tags: [],
      allTags: true,
      remote: "origin",
      review: null,
    }),
  );
  fireEvent.change(screen.getByLabelText("Tags to push"), { target: { value: "tag:all" } });
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: ["feature"],
      tags: ["all"],
      allTags: false,
      remote: "origin",
      review: null,
    }),
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "Push tags:" }));
  await waitFor(() =>
    expect(push).toHaveBeenLastCalledWith("/jj", {
      bookmarks: ["feature"],
      tags: [],
      allTags: false,
      remote: "origin",
      review: null,
    }),
  );
});

it("does not reactivate cached A preview during A to B to A selection", async () => {
  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  await screen.findByLabelText("Outgoing references");
  let finish!: (value: unknown) => void;
  push.mockReturnValueOnce(new Promise(() => {}));
  push.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await chooseBookmark("other");
  await chooseBookmark("feature");
  expect(screen.queryByLabelText("Outgoing references")).toBeNull();
  expect(screen.getByRole("button", { name: "Push" })).toBeDisabled();
  await act(async () => finish(ok(preview("fresh-token"))));
  await waitFor(() => expect(screen.getByRole("button", { name: "Push" })).not.toBeDisabled());
});

it("allows selected reference updates with no missing commit history", async () => {
  push.mockResolvedValueOnce(ok({ ...preview(), commits: [] }));
  render(<JjPushDialog onClose={vi.fn()} />);
  await chooseBookmark();
  await screen.findByLabelText("Outgoing references");
  expect(screen.getByText("No commits")).toBeInTheDocument();
  expect(screen.queryByText("Select a bookmark or tag to push")).toBeNull();
  expect(screen.getByRole("button", { name: "Push" })).not.toBeDisabled();
});
