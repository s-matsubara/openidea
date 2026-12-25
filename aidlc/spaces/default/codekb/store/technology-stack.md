# 技術スタック

## ランタイムとビルド

| 層 | 宣言されているバージョン・構成 | 根拠 |
| --- | --- | --- |
| UI | React 19、TypeScript 6.0、Zustand 5、CodeMirror 6 | `package.json` |
| フロントエンド開発・配布 | pnpm、Vite 8、CSS Modules | `package.json`、`vite.config.ts` |
| デスクトップ | Rust 2024 edition、最低 Rust 1.96、Tauri 2.13 | `Cargo.toml`、`src-tauri/Cargo.toml` |
| IPC 型生成 | Specta と tauri-specta 2.0.0-rc.26 | `Cargo.toml`、`src-tauri/Cargo.toml` |
| macOS ネイティブ | objc2 0.6、objc2-app-kit 0.3、objc2-foundation 0.3 | `src-tauri/Cargo.toml` |
| テスト | Vitest 5、Playwright 1.64、Cargo のテスト | `package.json`、`Cargo.toml` |

バージョンはマニフェスト宣言に基づく。ロック解決後の全依存バージョンは調査範囲外。

## エージェントの作業分離

画面は React ^19.3.1、開発環境は Vite ^8.3.5、画面のテストは Vitest ^5.0.5（package.json の指定）。Rust の VCS 層は設定された jj 実行ファイルを利用する。workspace の登録にパスが含まれない環境を考慮し、更新・削除時には所在地を検証する。
