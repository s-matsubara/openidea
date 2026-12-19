# U1 のテスト手順

## Test Framework Setup

既存の Rust テストランナー、Vitest、Playwright 設定を利用する。変更前に既存の Web テストが起動することを確認し、新規モジュールのテストを記述してから該当のフィルターで Red を確認する。テスト用の OS 判定と取得結果は注入またはスタブで制御する。

## Test Commands

- `pnpm vitest run src/features/web/browsers.test.ts src/features/web/browserLaunch.test.tsx`
- `cargo test --manifest-path src-tauri/Cargo.toml browser_app_icons::tests`（計画で追加する Rust モジュールのテスト）

## Expected Coverage Targets

Standard 戦略で各対象コンポーネントの主要な分岐を5〜8件の単体テストで確認し、登録照合と画面への応答、二つの表示箇所を統合テストで確認する。Classic の既存テストを維持する。全体の承認済み検証コマンドは作業単位のチェックポイントで扱う。

## Mocking and Test Data

手動登録と自動検出に別 ID を持つ同一アプリ、画像なし、取得中、対象外 OS、変更済み登録、表示失敗を用意する。時刻や OS の状態に依存しない画像フィクスチャを用いる。macOS の実アプリでの確認は手順と結果を別途記録する。
