# 解析記録

## Run Record

- Date: 2026-12-20
- Commit: 02ed0959fb1d192b639f9bed6c15604308a06486

ブラウザ設定と HTML エディタの連携、デスクトップ IPC、既存の macOS アプリアイコン取得を重点的に確認した。

## Scope of Analysis

```yaml
scope_version: 1
kind: partial
intent: browser-app-icons
fingerprint: 8eafb9179e36ab8069c350d2dcc28f98151c7884
analyzed:
  paths:
    - src/features/web/BrowserSettings.tsx
    - src/features/web/browsers.ts
    - src/features/web/WebEditor.tsx
    - src/features/web/index.ts
    - src-tauri/src/commands/web.rs
    - src-tauri/src/xcode_icon.rs
    - crates/ide-web/src/browsers.rs
    - crates/ide-web/src/registrations.rs
  components:
    - ブラウザ設定と登録
    - ブラウザ検出と起動
    - デスクトップ Web コマンド
    - HTML エディタと Web アクション
    - macOS アプリアイコンの既存実装
shallow:
  paths:
    - src/editor/
    - src/platform/
    - src/ui/
    - src-tauri/
    - crates/
    - java/
    - mobile/
    - docs/
    - e2e/
    - perf/
    - evals/
    - plugins/
    - sdk/
    - wit/
    - languages/
    - fixtures/
    - scripts/
    - smoke/
```
