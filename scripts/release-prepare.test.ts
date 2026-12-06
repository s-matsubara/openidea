// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  SNAPSHOT,
  apiVersion,
  cargoVersion,
  parseVersion,
  setCargoVersion,
  setJsonVersion,
  syncApiSnapshot,
} from "./release-prepare.ts";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

it("rejects the Release 46 mismatch before changing any release files", () => {
  const root = mkdtempSync(join(tmpdir(), "release-preflight-"));
  dirs.push(root);
  for (const dir of ["scripts", "src-tauri", "node_modules/@tauri-apps/plugin-dialog", "node_modules/.pnpm"]) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  for (const file of ["release-prepare.ts", "verify-tauri-versions.py"]) {
    copyFileSync(new URL(file, import.meta.url), join(root, "scripts", file));
  }
  const files = {
    "package.json": JSON.stringify({ version: "2026.2.29", dependencies: { "@tauri-apps/plugin-dialog": "^2.8.4" } }),
    "src-tauri/Cargo.toml": '[package]\nname = "openidea"\nversion = "2026.2.29"\n',
    "src-tauri/tauri.conf.json": '{"version":"2026.2.29"}',
    "Cargo.lock": '[[package]]\nname = "tauri-plugin-dialog"\nversion = "2.8.3"\n',
    "node_modules/@tauri-apps/plugin-dialog/package.json": '{"version":"2.9.0"}',
    "pnpm-lock.yaml": "fixture lock\n",
    "node_modules/.pnpm/lock.yaml": "fixture lock\n",
  };
  for (const [path, content] of Object.entries(files)) writeFileSync(join(root, path), content);
  const result = spawnSync(process.execPath, [join(root, "scripts/release-prepare.ts"), "2026.2.30"], {
    encoding: "utf8",
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Tauri dependency version check failed");
  expect(result.stderr).toContain("2.8.3 / @tauri-apps/plugin-dialog 2.9.0");
  for (const [path, content] of Object.entries(files)) expect(readFileSync(join(root, path), "utf8")).toBe(content);
});

function repo(wit: Record<string, string>, snapshot: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "release-prepare-"));
  dirs.push(root);
  for (const [dir, files] of [
    ["wit", wit],
    [SNAPSHOT, snapshot],
  ] as const) {
    mkdirSync(join(root, dir), { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(join(root, dir, name), text);
  }
  return root;
}
const pkg = (version: string) => `package openidea:plugin@${version};\n`;

describe("versions", () => {
  it("accepts x.y.z with or without a leading v", () => {
    expect(parseVersion("0.1.38")).toBe("0.1.38");
    expect(parseVersion("v0.1.38")).toBe("0.1.38");
    expect(() => parseVersion("0.1")).toThrow();
    expect(() => parseVersion(undefined)).toThrow();
  });

  it("changes only the application package version in Cargo.toml", () => {
    const toml = [
      "[workspace]",
      'members = ["crates/*"]',
      "",
      "[package]",
      'authors = ["a"]',
      'version = "0.1.37"',
      'edition = "2024"',
      "",
      "[workspace.dependencies]",
      'foo = { version = "0.1.37" }',
      "",
    ].join("\n");
    expect(cargoVersion(toml)).toBe("0.1.37");
    const next = setCargoVersion(toml, "0.1.38");
    expect(cargoVersion(next)).toBe("0.1.38");
    expect(next).toContain('foo = { version = "0.1.37" }');
    expect(next.split("\n")).toHaveLength(toml.split("\n").length);
  });

  it("keeps a JSON file's formatting", () => {
    const json = '{\n  "name": "openidea",\n  "version": "0.1.37",\n  "private": true\n}\n';
    expect(setJsonVersion(json, "0.1.38")).toBe(json.replace("0.1.37", "0.1.38"));
  });
});

describe("plugin API snapshot", () => {
  it("copies wit/ over the snapshot when the API version moved, dropping stale files", () => {
    const root = repo(
      { "plugin.wit": pkg("1.2.0"), "indexing.wit": pkg("1.2.0") },
      { "plugin.wit": pkg("1.1.0"), "old.wit": pkg("1.1.0"), "README.md": "kept" },
    );
    expect(syncApiSnapshot(root)).toEqual({ from: "1.1.0", to: "1.2.0", copied: true });
    expect(readdirSync(join(root, SNAPSHOT)).sort()).toEqual(["README.md", "indexing.wit", "plugin.wit"]);
    expect(apiVersion(readFileSync(join(root, SNAPSHOT, "plugin.wit"), "utf8"))).toBe("1.2.0");
  });

  it("leaves the snapshot alone when the API is unchanged", () => {
    const root = repo({ "plugin.wit": pkg("1.1.0") + "// edited\n" }, { "plugin.wit": pkg("1.1.0") });
    expect(syncApiSnapshot(root)).toEqual({ from: "1.1.0", to: "1.1.0", copied: false });
    expect(readFileSync(join(root, SNAPSHOT, "plugin.wit"), "utf8")).toBe(pkg("1.1.0"));
  });
});
