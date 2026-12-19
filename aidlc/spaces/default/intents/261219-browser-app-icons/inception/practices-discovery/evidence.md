# 調査根拠とインタビュー結果

| 調査対象 | 確認内容 |
| --- | --- |
| `jj --ignore-working-copy log`、`AGENTS.md`、`CONTRIBUTING.md` | フォークは `main` をリリース元とし、限定した差分と検証結果を伴う PR 手順がある。jj 履歴に `main` とリリースタグを確認。マージ方式や保護設定は履歴の一部だけからは確定しない。 |
| `.github/workflows/pr-check.yml`、`CONTRIBUTING.md` | PR ワークフローは検証欄や視覚的証拠を検査。テスト順序はワークフローからは分からない。 |
| `.github/workflows/release.yml`、`docs/releases/README.md` | 新規タグに紐づく手動ディスパッチと、署名・公証・更新マニフェストを経た公開。確認した配布手順にはステージング環境の記載がない。 |
| 既存コード解析の `code-structure.md` と `technology-stack.md` | Rust・Tauri・React の構成と、Vitest・Playwright・Cargo の検証入口。 |
| 既存コード解析の `dependencies.md` と `architecture.md` | デスクトップ IPC、ブラウザ登録、エディタ表示で検証対象が分かれる。 |
| 既存コード解析の `code-quality-assessment.md` と `business-overview.md` | 既存テストと今回対象の利用経路。実機の取得結果は今回の静的調査の対象外。 |
| `aidlc/spaces/default/memory/team.md` と `project.md` | 既に承認された慣行の記載は確認できなかった。 |

## インタビューで決めたこと

- 第1問では、実装前に受け入れ条件とテストを用意する方針を選択した。開発慣行では TDD として記録した。
- 第2問では、macOS のブラウザアプリからアイコンを取得してエディタに表示する最小版を先に検証し、その後にフォールバックなど残りの動作を仕上げる方針を選択した。

回答は [開発・検証手順の確認](practices-discovery-questions.md) に記録した。今回の作業範囲は Inception。実機動作とテスト結果は実装時に確認する。
