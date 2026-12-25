# jj workspace 対応のテスト手順

## Setup

プロジェクト直下で既存の Cargo テストと Vitest 設定を使用する。jj、Git、pnpm とプロジェクトの依存関係を確認する。各層でテストを先に追加し、期待した失敗、実装後の成功、整理後の再成功を記録する。

## Commands

最初に既存の設定テストを実行する。

```sh
rtk pnpm vitest run src/features/settings/__tests__/vcsMappingsKinds.test.tsx
```

追加する Rust テスト名に agent_jj_ を付ける。テスト追加後は対象件数がゼロなら未検証とする。

```sh
rtk cargo test -p ide-core -p ide-vcs -p ide-agent -p ide-host agent_jj_
rtk pnpm vitest run src/features/settings/__tests__/vcsMappingsKinds.test.tsx src/features/agents/HomeEditor.test.tsx src/features/agents/session/ChangesTab.test.tsx src/features/vcs/__tests__/jjWorkspaces.test.tsx
```

## Expected coverage targets

Rust 12件と Vitest 3件を予定。全11要件に検証を割り当てる。

| 対象 | 検証内容 |
|---|---|
| Rust 1–2 | FR1, FR3, NFR3。旧設定・タスクの互換性、新形式の保存と復元 |
| Rust 3–5 | FR1–FR4。手動追加・除外・同居の判定、起点の一意性と未確定編集、登録置換・stale 復旧 |
| Rust 6–7 | FR2, FR7, NFR2。共通起点で2案を並列実行、片方の作成失敗と再試行時の重複防止 |
| Rust 8 | FR4。親の書き換え後も全体・ターン別の比較と選択復元ができ、既存編集が残る |
| Rust 9–10 | FR5, FR6。全体採用の ID・説明・系列、部分採用の単一 change、取消と別案採用、後続編集時の停止 |
| Rust 11 | FR8, NFR1。保持・破棄・取消、共有・部分採用・利用者所有・登録差し替えの保護 |
| Rust 12 | FR1, NFR2。画面表示後の設定変更で単独・一括とも開始を拒否し、元の作業場所で実行しない |
| Vitest 1–3 | FR1–FR8, NFR3。ルート別選択の保存、複数案生成中のタスク切替、比較・採用・取消と削除選択の要求内容 |

## テストデータと代替処理

テストごとに専用の一時リポジトリを作り、Git 単独、jj 単独、同居、複数ルートを用意する。元の編集と各案に異なる内容を使い、実行前後のファイル・登録・change ID を照合する。実際の jj CLI で履歴と削除を検証し、外部エージェント応答と途中失敗のみ制御する。画面テストは IPC を模擬する。利用者のリポジトリで破棄操作を試さない。

## 実機確認

Tauri の実行中アプリで設定保存と再起動、Commit 表示、既存 Git タスクの再開・レビュー・削除、jj での2案生成、差分取得中の画面切替、全体・部分採用と取消、保持後の再参照、破棄とキャンセルを確認する。実行できなかった項目は理由とともに記録する。
