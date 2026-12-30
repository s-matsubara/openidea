import type { ThemeDef } from "@/bindings";
import { isEditorPalette, themeSchemeAttributes } from "@/platform/colorScheme";
import { addContributedScheme, pluginSchemeRef } from "@/platform/themes";

/** Validate once when the plugin contribution is projected, never while painting. */
export function registerThemeScheme(
  pluginId: string,
  origin: string,
  theme: Pick<ThemeDef, "id" | "name" | "kind" | "tokens" | "attributes">,
) {
  const id = pluginSchemeRef(pluginId, theme.id);
  const attributes = themeSchemeAttributes(theme.attributes, id);
  if (!isEditorPalette(theme.tokens) && !Object.keys(attributes).length) return;
  return addContributedScheme({
    id,
    label: theme.name,
    origin,
    kind: theme.kind === "light" ? "light" : "dark",
    tokens: theme.tokens,
    attributes,
  });
}
