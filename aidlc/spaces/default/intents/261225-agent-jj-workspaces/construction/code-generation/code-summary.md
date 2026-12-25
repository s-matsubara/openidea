# エージェントの Jujutsu workspace 対応

## Files Created and Modified

- `crates/ide-agent/src/jj_workspace.rs`（新規）
- `crates/ide-agent/src/lib.rs`
- `crates/ide-agent/src/model.rs`
- `crates/ide-agent/src/observability.rs`
- `crates/ide-agent/src/tests/jj.rs`（新規）
- `crates/ide-agent/src/tests.rs`
- `crates/ide-agent/src/worktree.rs`
- `crates/ide-core/src/workflow_settings.rs`
- `crates/ide-host/src/mcp/automations.rs`
- `crates/ide-host/src/ops/agent.rs`
- `crates/ide-host/src/ops/vcs/commands.rs`
- `crates/ide-host/src/project.rs`
- `crates/ide-host/tests/integration/agent_automations.rs`
- `crates/ide-host/tests/integration/trust_git_binary.rs`
- `crates/ide-vcs/src/cli.rs`
- `crates/ide-vcs/src/jj.rs`
- `crates/ide-vcs/src/lib.rs`
- `crates/ide-vcs/src/repo.rs`
- `crates/ide-vcs/src/roots.rs`
- `src/bindings.ts`
- `src/features/agents/commitMessage.test.ts`
- `src/features/agents/optimizePrompt.test.ts`
- `src/features/agents/CompareModelsPopup.tsx`
- `src/features/agents/HomeEditor.test.tsx`
- `src/features/agents/HomeEditor.tsx`
- `src/features/agents/ParallelComparisonEditor.tsx`
- `src/features/agents/deleteTasksDialog.tsx`
- `src/features/agents/parallelComparison.test.tsx`
- `src/features/agents/session/ChangesTab.test.tsx`（新規）
- `src/features/agents/session/ChangesTab.tsx`
- `src/features/agents/session/SessionHeader.tsx`
- `src/features/agents/store.ts`
- `src/features/agents/symbolLinks.ts`
- `src/features/agents/taskActions.ts`
- `src/features/settings/__tests__/vcsMappingsKinds.test.tsx`
- `src/features/settings/pages/vcs.tsx`
- `src/features/vcs/CommitView.tsx`
- `src/features/vcs/store.ts`
- `src/platform/locales/text/en.json`
- `src/platform/locales/text/zh.json`
- `src/platform/workflowSettings.ts`

## Key Implementation Decisions

- 設定の `vcs.mappings.kinds` に同居ルートの選択を保存する。除外を優先し、指定されていない同居ルートでは jj を使用する。タスク作成時はホストで実効 VCS と分離方式を照合する。
- 分離方式を `jjWorkspace` として保存し、再開時に登録名・パスとリポジトリを検証する。比較時は起点の commit ID を先に確定する。旧タスクの新項目は空として扱う。
- 開始時と各ターン開始時の履歴を基準に差分を取得する。全体採用では元の作業の上に系列を移し、選択採用では専用の change に指定したファイルを復元する。
- 専用 workspace の削除時は保持を既定とする。採用済み、別の参照や子孫の存在、所有権が確認できない場合には破棄を拒否する。再利用した workspace の削除は拒否し、作業場所を残してタスクだけ削除できる。
- 自動評価の拡張は対象外。列挙型追加に伴う自動化側の網羅性と既存の呼び出しの互換性を調整した。

## Test Coverage Summary

| 対象 | 先行テストで確認した失敗 | 実装後 |
| --- | --- | --- |
| 設定・保存 | E0609 kinds、E0433 MappingKind、E0599 JjWorkspace | 初回 2 件成功 |
| VCS | E0599 jj_resolve_revision、jj_verify_workspace、mapped_with_choices。テスト引数にも E0061 | 3 件成功。Git の実行範囲を限定する変更で再検出した RefCell 借用エラーも修正した |
| タスク | E0432 jj_workspace。追加テストで tip.time_ms > 0 の失敗 | ide-agent 9 件成功。作業場所分離、再試行、差分、全体採用と取消、部分採用と後続編集の保護、履歴、共有、保持を検査 |
| API | E0425 validate_isolation。既存の自動化処理で E0004 | ide-host 1 件成功。単独・一括で共通の照合関数を検査 |
| UI | 3 件失敗、38 件成功。Git 選択肢、Isolation ボタン、履歴グループが不足 | 指定の 4 ファイルで当初 41 件成功。削除確認・比較要求・既存 Git 回帰・翻訳検査を含めた最終確認で 13 ファイル、262 件成功、9 件スキップ |

- 基準の設定画面テストは 2 件成功。既存 Git の `rtk cargo test -p ide-agent worktree` は 50 件成功、外部 Claude を使う 1 件は無視。
- `rtk cargo test -p ide-core -p ide-vcs -p ide-agent -p ide-host --lib agent_jj_` で 14 件成功。ディスクの空きが限られるため、各クレートの対象テストを収録するライブラリに限定した。全統合テストと全 OS の実行は未確認。
- `rtk pnpm vitest run src/features/settings/__tests__/vcsMappingsKinds.test.tsx src/features/agents/HomeEditor.test.tsx src/features/agents/session/ChangesTab.test.tsx src/features/vcs/__tests__/jjWorkspaces.test.tsx src/platform/locales/textCatalog.test.ts src/features/agents/parallelComparison.test.tsx src/features/agents/commitMessage.test.ts src/features/agents/optimizePrompt.test.ts src/features/agents/draft.test.ts src/features/agents/symbolLinks.test.ts src/features/agents/agents.test.ts src/features/settings/__tests__/jjMappings.test.tsx src/features/vcs/__tests__/jjWorkingCopyView.test.tsx`
- `rtk pnpm gen:bindings` は 3 件成功。生成差分は agentDelete、DetectedVcsRoot、Isolation、MappingKind、VcsMappings に限定。リンカーが compact unwind の上限警告を出した。
- `rtk pnpm typecheck` 成功。変更ファイル対象の oxlint で既存の set-state-in-effect 指摘が比較画面と ChangesTab に残った。

- `rtk pnpm build` 成功。Vite は既存の起動スクリプトや依存モジュールで警告を出した。Safari 15.4 向け API と構文の検査も成功した。
- `rtk cargo fmt --all --check` と変更したフロントエンド 21 ファイルの oxfmt 検査は成功した。
- 削除 API の拡張で既存テスト 8 件が 3 引数を期待して失敗した。通常の削除で 4 番目の破棄指定が false のままであることを検証して再実行した。

- 実機確認後に TaskFile からの復元で採用済みフラグを Git の台帳だけから復元する問題を追加テストで再現した。jj の採用記録を優先するよう修正し、`rtk cargo test -p ide-agent --lib agent_jj_` は追加 2 件を含む 11 件成功。2案の一括生成、全体採用、AgentManager 再起動、取消、別案の部分採用と取消、未記録編集を含む明示破棄を検査した。続けて `rtk cargo test -p ide-agent --lib worktree` は 50 件成功、1 件無視。実機テストはこの復元修正より前のバイナリを用いた。

## Deviations and Unverified Items

- 開発版の実 IPC で専用の一時同居リポジトリを使用した。Git → 除外 → jj の実効ルート、idle 2案の別 workspace と example.txt の差分、全体採用と取消、部分採用と取消、保持削除と破棄削除が成功した。保持した change yvxkmszxzwpq の example.txt は削除後も jj file show で first と確認した。
- 復元修正後に開発版を再ビルドした。実 IPC で idle の2案を作成し、片方の restart.txt を全体採用した。アプリ再起動後、同じタスク ID で差分取得、採用取消、削除が成功した。続けて同居ルートを Git に切り替えて Git worktree タスクを作成し、再起動後も Git の設定、既存タスクの差分取得と削除を確認した。実モデルへの送信、画面の目視と操作中の応答性は未確認。
- UI の先行テストは bindings の生成と並行し、生成結果の確認後に型を合わせた。全体テスト以外の追加試験では履歴情報と共有ブックマークの保護を検証した。
- 複数 change の破棄と、再利用した workspace の系列全体の移動は、所有権を証明できない場合に拒否する。想定外の中断からの完全な復旧、外部プロセスとの同時書き込み、別の作業場所からの採用後編集の全パターンは未検証。
- 一部の UI テストは表示・設定・操作可否を検証する。実際のプロバイダーによる並列実行と再起動後の一連の操作はこれらのテストでは確認できない。
