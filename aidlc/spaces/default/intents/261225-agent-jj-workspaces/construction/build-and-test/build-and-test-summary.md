# jj workspace のビルドとテスト

既存の Rust と pnpm 環境で、単一の実装を対象に実リポジトリ試験と Vitest を実行する。FR1–8、NFR1–3 を対象とし、数値の行カバレッジ下限はない。

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| Build | 実装計画20 | Rust と UI ビルド成功 | 両方成功 | dist、target/debug/openidea-server | Build and Test | Met |
| Tests | テスト計画 | 対象テスト失敗0件 | Rust 16件、Vitest 42件成功 | test-results.md | Build and Test | Met |
| NFR3 | 要件 | 操作中の画面切替と既存 Git 互換性 | 両要求中に切替成功、Git 再開確認 | Tauri WebKit 9223、code-summary.md | Build and Test | Met |

ビルドと対象試験は成功。実機では macOS Tauri WebKit の実 IPC を使用した。外部モデル呼び出し、全件回帰、配布検証は対象試験に含まない。既存の React lint 指摘2件が残る。公開可否は未判定。
