import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ask } from "@/workbench/messages";
import { confirmDeleteTasks } from "../deleteTasksDialog";
vi.mock("@/workbench/messages", async (original) => ({
  ...(await original<typeof import("@/workbench/messages")>()),
  ask: vi.fn(),
}));

it("keeps Jujutsu changes by default and honours cancellation", async () => {
  const task = { id: "jj", isolation: "jjWorkspace", provider: "fake" } as AgentTask;
  vi.mocked(ask)
    .mockResolvedValueOnce({ button: "ok", checked: true })
    .mockResolvedValueOnce({ button: "cancel", checked: true });
  expect(await confirmDeleteTasks([task])).toMatchObject({ removeWorktree: true, discardJj: false });
  expect(await confirmDeleteTasks([task])).toBeNull();
});
import type { AgentTask } from "@/bindings";
import { useAgents } from "../store";
import { useChangesOptions } from "../changesOptions";
import { useTaskChanges } from "./ChangesTab";

it("groups Jujutsu workspace changes for review", () => {
  const previous = useAgents.getState();
  const options = useChangesOptions.getState();
  try {
    useChangesOptions.setState({ groupByCommit: true });
    useAgents.setState({ tasks: new Map([["jj", { id: "jj", isolation: "jjWorkspace" } as AgentTask]]) });
    expect(renderHook(() => useTaskChanges("jj")).result.current.grouped).toBe(true);
  } finally {
    useAgents.setState(previous);
    useChangesOptions.setState(options);
  }
});
