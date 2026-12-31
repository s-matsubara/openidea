import { expect, it } from "vitest";
import { contributedScheme, pluginSchemeRef } from "@/platform/themes";
import { registerThemeScheme } from "./themeAttributes";

it("registers an attributes-only palette, replaces it on reload and removes it on disable", () => {
  const id = pluginSchemeRef("test", "demo");
  const register = (italic: boolean) =>
    registerThemeScheme("test", "Demo", {
      id: "demo",
      name: "Demo",
      kind: "dark",
      tokens: {},
      attributes: { "rust.variable": { italic } },
    });
  const first = register(true);
  try {
    expect(contributedScheme(id)?.attributes?.["rust.variable"]).toEqual({ italic: true });
    const second = register(false);
    try {
      first?.();
      expect(contributedScheme(id)?.attributes?.["rust.variable"]).toEqual({ italic: false });
    } finally {
      second?.();
    }
    expect(contributedScheme(id)).toBeUndefined();
  } finally {
    first?.();
  }
});
