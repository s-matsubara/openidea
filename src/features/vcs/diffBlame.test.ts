import { describe, expect, it } from "vitest";
import { diffBlameTarget, diffBlamePane } from "./diffBlame";

describe("diffBlameTarget", () => {
  it("blames a revision on its own history, at the path it had there", () => {
    expect(diffBlameTarget({ type: "rev", rev: "abc123^" }, "/p/A.java", true)).toEqual({
      path: "/p/A.java",
      revision: "abc123^",
    });
    expect(diffBlameTarget({ type: "rev", rev: "abc123", path: "/p/Old.java" }, "/p/A.java", true)).toEqual({
      path: "/p/Old.java",
      revision: "abc123",
    });
  });

  it("blames the index on HEAD and the working file like the editor", () => {
    expect(diffBlameTarget({ type: "rev", rev: ":0" }, "/p/A.java", true)).toEqual({
      path: "/p/A.java",
      revision: "HEAD",
    });
    expect(diffBlameTarget({ type: "worktree" }, "/p/A.java", true)).toEqual({ path: "/p/A.java" });
  });

  it("offers nothing for content outside Git", () => {
    for (const side of [
      { type: "file", path: "/p/B.java" },
      { type: "text", text: "x", label: "Clipboard" },
      { type: "history", id: "1", label: "Local History" },
    ] as const)
      expect(diffBlameTarget(side, "/p/A.java", true)).toBeNull();
    expect(diffBlameTarget({ type: "worktree" }, "/p/A.java", false)).toBeNull();
  });
});

it("keeps the selected jj diff pane pinned to its own revision even without Git", () => {
  const jj = { root: "/p", path: "/p/a.txt", commit: "a".repeat(40) };
  const view = {} as import("@codemirror/view").EditorView;
  const host = {
    data: {
      path: jj.path,
      left: { type: "text", text: "before", label: "parent", jjBlame: jj },
      right: { type: "text", text: "after", label: "clipboard" },
    },
  } as unknown as import("./diffViewerProviders").DiffViewerHost;
  const pane = { side: "left", view } as import("./diffViewerProviders").DiffViewerPane;
  expect(diffBlamePane(host, pane)).toEqual({ path: jj.path, view, jj });
  expect(diffBlamePane(host, { ...pane, side: "right" })).toBeNull();
});
