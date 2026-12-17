import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { usePlatform } from "@/platform/platformInfo";
import { useBrowsers } from "./browsers";
import { BrowserSettings } from "./BrowserSettings";

const fixture = vi.hoisted(() => ({
  entries: [] as { id: string; name: string; path: string; available: boolean }[],
  add: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/platform/ipc", async (original) => {
  const actual = await original<typeof import("@/platform/ipc")>();
  return {
    ...actual,
    isTauri: () => true,
    commands: {
      ...actual.commands,
      webBrowsers: async () => ({
        status: "ok",
        data: [{ id: "safari", name: "Safari" }, ...fixture.entries.filter((e) => e.available)],
      }),
      webBrowserRegistrations: async () => ({ status: "ok", data: [...fixture.entries] }),
      webBrowserAdd: async () => {
        fixture.add();
        fixture.entries = [{ id: "custom:dia", name: "Dia", path: "/Applications/Dia.app", available: true }];
        return { status: "ok", data: null };
      },
      webBrowserRemove: async (id: string) => {
        fixture.remove(id);
        fixture.entries = fixture.entries.filter((e) => e.id !== id);
        return { status: "ok", data: null };
      },
    },
  };
});
beforeEach(() => {
  fixture.entries = [];
  vi.clearAllMocks();
  usePlatform.setState({ os: "macos" });
});
afterEach(cleanup);

it("adds from the native chooser, reloads after reopening settings, removes, and retains built-ins", async () => {
  const first = render(<BrowserSettings />);
  fireEvent.click(screen.getByRole("button", { name: "Add Browser…" }));
  await screen.findByText("Dia");
  expect(fixture.add).toHaveBeenCalledExactlyOnceWith();
  expect(useBrowsers.getState().list.map((b) => b.id)).toEqual(["safari", "custom:dia"]);
  first.unmount();
  render(<BrowserSettings />);
  await screen.findByText("/Applications/Dia.app");
  fireEvent.click(screen.getByRole("button", { name: "Remove browser Dia" }));
  await waitFor(() => expect(screen.queryByText("Dia")).toBeNull());
  expect(fixture.remove).toHaveBeenCalledExactlyOnceWith("custom:dia");
  expect(useBrowsers.getState().list.map((b) => b.id)).toEqual(["safari"]);
  expect(screen.getByText(/Default Browser/)).toBeTruthy();
});

it("shows moved apps for removal without offering them as browser candidates", async () => {
  fixture.entries = [{ id: "custom:dia", name: "Dia", path: "/Applications/Dia.app", available: false }];
  render(<BrowserSettings />);
  await screen.findByText("Moved or uninstalled. Remove this entry and add the application again.");
  expect(useBrowsers.getState().list.map((b) => b.id)).toEqual(["safari"]);
});

it("does not advertise unsupported Linux registration", () => {
  usePlatform.setState({ os: "linux" });
  render(<BrowserSettings />);
  expect((screen.getByRole("button", { name: "Add Browser…" }) as HTMLButtonElement).disabled).toBe(true);
});
