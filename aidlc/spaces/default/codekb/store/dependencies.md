# 依存関係

## ブラウザ機能

- `src/features/web` は IPC、アクション、ファイル種別、設定、ワークベンチ拡張、UI プリミティブを利用する。一覧の状態管理は Zustand。
- `src-tauri` の Web アダプタは `ide-web` の `BrowserRegistry` とブラウザ型、`ide-host` の `blocking`、`ide-core` の結果型に依存する。
- `ide-web` は `open` でブラウザを起動し、`plist` でアプリのメタデータを検証し、`serde_json` で登録を保存する。バインディングのため `specta` を使う。詳細は `crates/ide-web/Cargo.toml`。
- Xcode の取得経路はデスクトップ側にすでにある AppKit・Foundation のバインディングと `base64` を使う。デスクトップの CSP は画像に `data:` を許可する（`src-tauri/tauri.conf.json:29`）。

## エージェントの作業分離

`ide-host` が `ide-agent` に Git 有効設定と別 VCS の検出処理を渡す。`ide-agent` は `ide-vcs::Repo` を参照する。`.jj` と `.git` が同居すると `repo.rs:157` では jj が優先される。一方 `backend_changes.rs:21` は Git 有効時に Repo を発見するとプロバイダー探索を打ち切る。ここでの発見だけでは Git worktree の利用可否は決まらない。
