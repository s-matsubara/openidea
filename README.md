<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src-tauri/icons/source/openidea-wordmark-dark.svg">
    <img src="src-tauri/icons/source/openidea-wordmark.svg" alt="OpenIDEA" height="56">
  </picture>
</p>

<p align="center">
  A fork of OpenIDEA with Jujutsu (jj) support.
</p>

<p align="center">
  English · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://github.com/s-matsubara/openidea/releases"><b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="https://openidea.sh">Website</a>
  &nbsp;·&nbsp;
  <a href="https://openidea.sh/en/introduction">Docs</a>
</p>

Demo from upstream OpenIDEA

https://github.com/user-attachments/assets/234dd54c-1255-4b3a-b35c-533d78d737c0

## About this fork

I maintain this fork to tailor OpenIDEA to my own development environment.

My main focus is Jujutsu (jj) support. I also add or change features to make OpenIDEA easier for me to use.

## What's different

### Jujutsu support

- Inspect change history and local and remote bookmarks in the Log tab of the Jujutsu tool window.
- See the workspaces for your repository in the Workspaces tab.
- Push Jujutsu bookmarks and tags directly from the IDE.

### Language-specific colors

I’m expanding support for language-specific colors in OpenIDEA so I can keep using the color schemes I used in IntelliJ IDEA.

To apply the colors defined in a color scheme file (`.icls`), OpenIDEA needs built-in support for each language’s color attributes. I’m focusing on the languages I use most often.

### Security updates

Since I maintain this fork for personal use, I may prioritize addressing security risks over preserving compatibility or existing functionality.

If a vulnerability requires urgent attention, I may release a fix without waiting for upstream to address it.

## Download

[GitHub Releases for this fork](https://github.com/s-matsubara/openidea/releases)

## Plugins

Plugins add actions, completion, quick fixes, tool windows, custom editors,
themes, file icons and languages. They run as sandboxed WebAssembly components;
themes, icon themes and languages need no code at all.

Install them from Settings › Plugins, or start your own with
`openidea-plugin new` — see [Writing OpenIDEA plugins](https://openidea.sh/en/plugins/overview).
The plugin API is still a preview.

## Upstream

[l0ng-ai/openidea](https://github.com/l0ng-ai/openidea)

## License

[Apache 2.0](LICENSE). Bundled third-party assets are listed in [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

<sub>Not affiliated with JetBrains. IntelliJ IDEA is a trademark of JetBrains s.r.o.</sub>
