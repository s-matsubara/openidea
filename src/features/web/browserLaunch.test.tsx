import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { registerAction } from "@/platform/actions";
import { disableRemote, enableRemote } from "@/platform/remote";
import { menuGroupItems } from "@/workbench/contributions";
import { WebEditor } from "./WebEditor";
import { activate } from "./index";
import { openInBrowser, useBrowsers } from "./browsers";

afterEach(() => {
  cleanup();
  disableRemote();
  vi.unstubAllGlobals();
  useBrowsers.setState({ list: [] });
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
        { id: "custom:dia", name: "Dia" },
        { id: "safari", name: "Safari" },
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
        { id: "custom:dia", name: "Dia" },
        { id: "safari", name: "Safari" },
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
