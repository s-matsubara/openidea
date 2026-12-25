# コード品質の所見

## 確認できた既存テスト

| 入口 | 対象 |
| --- | --- |
| `src/features/web/BrowserSettings.test.tsx` | 追加・削除後の一覧更新、利用できない登録の表示 |
| `src/features/web/browserLaunch.test.tsx` | エディタとメニューから同じ ID と URL で起動 |
| `src/features/web/browsers.test.ts` | ブラウザ列挙のルート判定など |
| `crates/ide-web/src/registrations.rs` | 再起動後の保存、重複、移動後の状態、削除、不正な登録ファイル |
| `src-tauri/src/xcode_icon.rs` | macOS 上でアプリ画像の PNG ヘッダーと寸法を確認 |

## 静的検査とリリース

`package.json` に型検査、Oxlint、Oxfmt、Knip、Vitest、Playwright の入口がある。Cargo の検査手順は `AGENTS.md` と `CONTRIBUTING.md` で案内している。GitHub Actions の `pr-check.yml` は UI 変更時の検証記述・画像を確認し、`release.yml` は手動起動でビルド・配布する。

## 影響と確認の限界

後続の設計では、既知ブラウザと登録済みブラウザのパスの解決を起動経路と揃え、画像の取得失敗が一覧や起動に波及しない境界を確認する。`IconButton` はアイコン名を受け取る設計のため、アプリ画像を描画する箇所、読み込み失敗時の扱い、既存のアクセシブル名を維持する方法を決める。メニューも現在のフォールバック関数の利用先であり、エディタ以外へ表示変更を波及させるかは後続工程で判断する。

今回の結果はソースとテスト定義の静的確認。カバレッジ数値、テスト結果、実機での画面表示や取得成功率は測定していない。

## エージェントの作業分離

`tests.rs:9775,10006,10222` は共有作業先の保護、一括分離・自動評価、採用案の切替を扱う。`jjWorkspaces.test.tsx` では登録操作と stale 状態を扱う。両者をつなぐ場合は同時開始、再起動後の再開、元の未確定編集と別タスクの保護、登録の差し替え、作成途中の失敗を検証したい。静的調査のみ。
