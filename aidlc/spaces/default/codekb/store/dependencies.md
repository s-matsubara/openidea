# 依存関係

## ブラウザ機能

- `src/features/web` は IPC、アクション、ファイル種別、設定、ワークベンチ拡張、UI プリミティブを利用する。一覧の状態管理は Zustand。
- `src-tauri` の Web アダプタは `ide-web` の `BrowserRegistry` とブラウザ型、`ide-host` の `blocking`、`ide-core` の結果型に依存する。
- `ide-web` は `open` でブラウザを起動し、`plist` でアプリのメタデータを検証し、`serde_json` で登録を保存する。バインディングのため `specta` を使う。詳細は `crates/ide-web/Cargo.toml`。
- Xcode の取得経路はデスクトップ側にすでにある AppKit・Foundation のバインディングと `base64` を使う。デスクトップの CSP は画像に `data:` を許可する（`src-tauri/tauri.conf.json:29`）。
