# コード構成

## ワークスペース

- `src/features/` は機能単位の UI と起動処理。今回の対象は `src/features/web/`。
- `src/editor/` はテキストエディタ、`src/workbench/` は機能の登録点、`src/platform/` は IPC・アクション・設定、`src/ui/` は UI プリミティブ。
- `src-tauri/` はデスクトップアプリとアダプタ。Web 用は `src-tauri/src/commands/web.rs`。
- `crates/` は Rust ドメイン群。今回の中心は `ide-web`、共有ホストの境界は `ide-host`、共通型は `ide-core`。
- `languages/` は言語定義、`java/` は Java 系連携、`plugins/` と `wit/` はプラグインとインターフェース定義、`mobile/` は Cargo ワークスペースの別メンバー。
- `e2e/`、`smoke/`、`evals/`、`perf/` は用途別の検証入口。詳しい解析範囲は `reverse-engineering-timestamp.md` に記録した。

## Web 機能のファイル分類

| ファイル | 役割 |
| --- | --- |
| `src/features/web/BrowserSettings.tsx` | 登録一覧の操作・表示 |
| `src/features/web/browsers.ts` | 一覧ストア、IPC 呼び出し、アイコン名選択 |
| `src/features/web/WebEditor.tsx` | エディタのツールバーとプレビュー |
| `src/features/web/index.ts` | ワークベンチへの登録とメニュー |
| `crates/ide-web/src/registrations.rs` | ローカル保存、登録検証、起動先解決 |
| `crates/ide-web/src/browsers.rs` | 既知ブラウザの OS 別探索と起動 |

## エージェントの作業分離

`crates/ide-agent/src/lib.rs` は単独起動（2558 行付近）、並列起動（2815 行付近）、自動評価（10745 行付近）を制御する。`worktree.rs` は分離先とファイル履歴を扱い、`backend_changes.rs` は別の VCS 向けの開始時コピーを管理する。UI は `src/features/agents/` と `src/features/vcs/` に分かれる。
