import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MenuList } from "@/ui/Menu";
import type { MenuItem } from "@/ui";
import { registerAction } from "@/platform/actions";
import { disableRemote, enableRemote } from "@/platform/remote";
import { menuGroupItems } from "@/workbench/contributions";
import { WebEditor } from "./WebEditor";
import { activate } from "./index";
import { loadBrowsers, openInBrowser, useBrowsers } from "./browsers";

const icon = "data:image/png;base64,iVBORw0KGgo=";

function pendingIcon() {
  let resolve!: (image: string) => void;
  const promise = new Promise<string>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

afterEach(() => {
  cleanup();
  disableRemote();
  vi.unstubAllGlobals();
  useBrowsers.setState({ list: [], icons: new Map() });
});

it("shows the registered app image in the editor without reopening it, preserving the automatic entry", async () => {
  const response = pendingIcon();
  const invoke = vi.fn((command: string) => {
    if (command === "web_browsers")
      return Promise.resolve([
        { id: "chrome", name: "Chrome" },
        { id: "custom:chrome", name: "Custom Chrome" },
      ]);
    if (command === "web_browser_icon") return response.promise;
    throw new Error(command);
  });
  vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
  await loadBrowsers();
  render(
    <WebEditor path="/p/index.html" tabId="icon-test">
      <div />
    </WebEditor>,
  );
  expect(screen.getByRole("button", { name: "Custom Chrome" }).querySelector("img")).toBeNull();
  await act(async () => response.resolve(icon));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Custom Chrome" }).querySelector("img")?.getAttribute("src")).toBe(icon),
  );
  expect(screen.getByRole("button", { name: "Chrome" }).querySelector("img")).toBeNull();
  expect(invoke.mock.calls.filter(([command]) => command === "web_browser_icon")).toHaveLength(1);
});

it("keeps the open submenu's icon until reopened and falls back in place after an image error", async () => {
  let callback = 0;
  const response = pendingIcon();
  vi.stubGlobal("__TAURI_INTERNALS__", {
    invoke: (command: string) => {
      if (command === "web_browsers") return Promise.resolve([{ id: "custom:dia", name: "Dia", executable: null }]);
      if (command === "web_browser_icon") return response.promise;
      if (command.startsWith("plugin:event|")) return Promise.resolve(1);
      throw new Error(command);
    },
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
    transformCallback: () => ++callback,
  });
  const off = activate();
  try {
    await loadBrowsers();
    const root = menuGroupItems("openIn", { paths: ["/p/index.html"], dirs: [false] })[0] as { submenu: MenuItem[] };
    const first = render(<MenuList items={root.submenu} onDone={() => {}} />);
    const row = screen.getByRole("menuitem", { name: "Dia" });
    await act(async () => response.resolve(icon));
    expect(row.querySelector("img")).toBeNull();
    first.unmount();
    render(<MenuList items={root.submenu} onDone={() => {}} />);
    const reopened = screen.getByRole("menuitem", { name: "Dia" });
    const img = reopened.querySelector("img")!;
    expect(img.getAttribute("src")).toBe(icon);
    reopened.focus();
    fireEvent.error(img);
    expect(reopened.querySelector("img")).toBeNull();
    expect(document.activeElement).toBe(reopened);
  } finally {
    off();
  }
});

it.each(["unsupported platform", "failed IPC"])("keeps built-in and generic icons on %s", async (reason) => {
  const invoke = vi.fn(async (command: string) => {
    if (command === "web_browsers")
      return [
        { id: "safari", name: "Safari", executable: null },
        { id: "custom:dia", name: "Dia", executable: null },
      ];
    if (command === "web_browser_icon" && reason === "unsupported platform") return null;
    throw new Error(command);
  });
  vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
  await loadBrowsers();
  render(
    <WebEditor path="/p/index.html" tabId="fallback-test">
      <div />
    </WebEditor>,
  );
  const safari = screen.getByRole("button", { name: "Safari" });
  const dia = screen.getByRole("button", { name: "Dia" });
  expect(safari.querySelector("svg")).not.toBeNull();
  expect(dia.querySelector("svg")).not.toBeNull();
  expect(safari.querySelector("svg")?.innerHTML).not.toBe(dia.querySelector("svg")?.innerHTML);
  expect(safari.querySelector("img")).toBeNull();
  expect(dia.querySelector("img")).toBeNull();
});

it("does not apply an earlier list's image when the registered browser changes", async () => {
  const oldIcon = pendingIcon();
  let id = "custom:old";
  vi.stubGlobal("__TAURI_INTERNALS__", {
    invoke: (command: string, args: { id?: string }) => {
      if (command === "web_browsers") return Promise.resolve([{ id, name: "Registered" }]);
      if (command === "web_browser_icon") return args.id === "custom:old" ? oldIcon.promise : Promise.resolve(null);
      throw new Error(command);
    },
  });
  await loadBrowsers();
  id = "custom:new";
  await loadBrowsers();
  oldIcon.resolve(icon);
  await oldIcon.promise;
  expect(useBrowsers.getState().list.map((browser) => browser.id)).toEqual(["custom:new"]);
  expect(useBrowsers.getState().icons.has("custom:old")).toBe(false);
});

it("Open In and Web Editor send the forwarded remote URL to the local selected browser", async () => {
  const forwarded = "http://127.0.0.1:49271/remote-token/index.html?q=';$(touch%20nope)&x=1";
  let callback = 0;
  const opened: unknown[] = [];
  const invoke = vi.fn(async (command: string, args: Record<string, unknown>) => {
    if (command === "remote_invoke") {
      expect(args.cmd).toBe("web_url");
      expect(JSON.parse(args.args as string).path).toBe("/srv/remote-only/index.html");
      return JSON.stringify(forwarded);
    }
    if (command === "web_open") {
      opened.push(args);
      return null;
    }
    if (command === "web_browsers")
      return [
        { id: "custom:dia", name: "Dia", executable: null },
        { id: "safari", name: "Safari", executable: null },
      ];
    if (command.startsWith("plugin:event|")) return 1;
    throw new Error(`Unexpected local command: ${command}`);
  });
  vi.stubGlobal("__TAURI_INTERNALS__", {
    invoke,
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
    transformCallback: () => ++callback,
    unregisterCallback: () => {},
  });
  enableRemote({
    target: { kind: "ssh", config: "fixture" },
    root: "/srv/remote-only",
    host: "remote-only",
    os: "linux",
    commands: ["web_url"],
  });
  const saved = vi.fn();
  const offSave = registerAction({ id: "file.save", title: "Save", run: saved });
  const offWeb = activate();
  try {
    useBrowsers.setState({
      list: [
        { id: "custom:dia", name: "Dia", executable: null },
        { id: "safari", name: "Safari", executable: null },
      ],
    });
    const menu = menuGroupItems("openIn", { paths: ["/srv/remote-only/index.html"], dirs: [false] }).find(
      (item) => "label" in item && item.label === "Browser",
    ) as { submenu: { label?: string; run?: () => void }[] };
    expect(menu.submenu.some((item) => item.label === "Default Browser")).toBe(true);
    expect(menu.submenu.some((item) => item.label === "Safari")).toBe(true);
    menu.submenu.find((item) => item.label === "Dia")!.run!();
    await waitFor(() => expect(opened).toHaveLength(1));
    render(
      <WebEditor path="/srv/remote-only/index.html" tabId="test">
        <div />
      </WebEditor>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Dia" }));
    await waitFor(() => expect(opened).toHaveLength(2));
    await openInBrowser("/srv/remote-only/index.html");
    expect(opened).toEqual([
      { url: forwarded, browser: "custom:dia" },
      { url: forwarded, browser: "custom:dia" },
      { url: forwarded, browser: null },
    ]);
    expect(saved).toHaveBeenCalledTimes(3);
  } finally {
    offWeb();
    offSave();
  }
});
