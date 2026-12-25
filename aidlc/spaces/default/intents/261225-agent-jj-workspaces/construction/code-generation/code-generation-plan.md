## Summary

- Builds: Directory Mappings での Git・jj 選択、jj workspace での並列実行、比較、採用・取消、安全な削除
- Touches: crates/ide-{core,vcs,agent,host}、src/features/{settings,vcs,agents}、翻訳と生成バインディング
- Tests: 15件を予定（Rust 12件、Vitest 3件）。実際の jj リポジトリと起動したアプリでも確認

## 実装順

[承認済み要件](../../inception/requirements-analysis/requirements.md)に沿う。各層で失敗理由と成功結果を残す。自動評価、定期実行、エージェント間の協調、別マシンへの転送は対象外。

- [x] Step 1（全要件）既存の Cargo・Vitest 設定、jj 実行ファイル、テスト対象を確認し、[テスト手順](unit-test-instructions.md)の既存テストで基準を取る。新規テストの前に起動上の問題と既存の失敗を区別する。
- [x] Step 2（FR1, FR3, NFR3）データモデル Red。ide-core/src/workflow_settings.rs と ide-agent/src/tests.rs で旧設定・旧タスクの読み込みと新設定・新タスクの往復を検証する。
- [x] Step 3（FR1–FR8, NFR1–NFR3）データモデル Green。VcsMappings にルート別の選択 kinds を加え、added・excluded と同じキーで保存する。model.rs の Isolation に JjWorkspace を追加。タスク保存情報に任意の jjState を設け、repoRoot、workspaceName、workspaceRoot、ownerTaskId、baseCommitId、taskStart、turnStart、ownedChangeIds、adoption を保持する。adoption は採用前後の親・先端 ID、対象 change ID、選択パス、採用種別を記録する。旧データでは新項目を空として既存の分離方式を保持する。
- [x] Step 4（FR1, FR3）モデル Refactor。設定キーの正規化と旧データの既定値を一元化して再テストする。
- [x] Step 5（FR1–FR4, FR8, NFR1）リポジトリ Red。ide-vcs/src/repo.rs、jj.rs に同居時の明示指定、リビジョン解決、登録差し替え、開始時点の再現テストを置く。
- [x] Step 6（FR1–FR4, FR8, NFR1）リポジトリ Green。repo.rs・roots.rs で同一ルートの利用可能な VCS と選択結果を区別する。除外を優先し、指定がなければ jj 優先。明示 Git は再検出でも維持する。jj.rs・lib.rs で既存の workspace 操作を再利用し、作業コピーを記録後に @ または指定リビジョンを単一の commit ID に確定。曖昧な指定は作成前に拒否する。開始時点のツリーとファイルの保存コピーを組み合わせ、親の書き換え後も比較できるようにする。
- [x] Step 7（FR3, NFR1）リポジトリ Refactor。登録名・正規化パス・共有リポジトリの照合を共通化し、現在の作業場所と利用者所有の登録を削除できないことを再確認する。
- [x] Step 8（FR2–FR8, NFR1–NFR3）タスク処理 Red。ide-agent/src/tests.rs で並行起動、再開、差分、復元、採用・取消、削除、失敗後の再試行を実リポジトリで検証する。
- [x] Step 9（FR2, FR3, FR7, NFR2）タスク処理 Green。ide-agent/src/lib.rs の単独・一括起動から共通の jj_workspace.rs を呼ぶ。タスク ID ごとに作成を排他し、作成予定と登録結果を永続化する。再試行では登録を照合して再利用する。複数案の起点は一度だけ確定し、各案に固有の workspace を割り当てる。既存 workspace の再利用時は所有権を取得しない。再開時に欠落・置換・stale を検知し、復旧手順を示す。失敗した案だけを停止し、ローカルへの自動切替を防ぐ。
- [x] Step 10（FR4, NFR1）レビュー Green。worktree.rs と backend_changes.rs の保存・比較処理を活用し、タスク全体と直近ターンの基準を区別する。jj の履歴とファイル差分を返す。選択パスの復元前に最新の内容と所有範囲を再確認し、並行編集を検出したら中断する。
- [x] Step 11（FR5, FR6, NFR1, NFR2）採用 Green。元と作業先の両方を記録し、対象系列と影響する子孫を照合する。全体採用では対象系列を元の最新 change の後ろへ移し、説明・change ID・内部の親子関係を維持する。部分採用では基準から選択した差分だけを元の最新 change 上の新規 change に適用する。競合は事前に隔離先で検査する。採用先端の子に元 workspace 用の空の作業 change を設け、以後の編集を成果から分離する。取消時は採用記録と現在値を照合し、元の位置と移動した系列を戻す。リポジトリ全体の undo は使わない。途中失敗時は完了済み操作を照合して復旧し、外部変更があれば停止する。
- [x] Step 12（FR8, NFR1, NFR2）削除 Green。削除直前に登録、使用者、未記録の編集、共有・採用状態、子孫を再確認する。保持時は成果の change ID から再参照できることを検証する。明示破棄は専用と証明できる未採用分だけに限定し、部分採用済みの元 change は保護する。判断不能時は破棄を止める。取消時は登録もファイルも維持する。
- [x] Step 13（FR2–FR8）タスク処理 Refactor。分離方式ごとの分岐、再検証、エラー情報を集約し、Git の既存テストも再実行する。
- [x] Step 14（FR1, FR3, FR7, NFR2）API Red。ide-host/src/ops/agent.rs で設定変更後の古い開始要求が単独・一括とも拒否されることを検証する。
- [x] Step 15（FR1–FR8, NFR2, NFR3）API Green。ide-host/src/project.rs と ops/vcs/commands.rs で Commit 画面と共通の実効ルートを公開し、ops/agent.rs で対象ルートと要求した分離方式を実行直前に照合する。既存の開始・再開・差分・採用・削除要求に jj の起点、登録先、保持・破棄選択を渡す。信頼判定を維持し、長時間処理はブロッキング用スレッドで実行する。pnpm gen:bindings で src/bindings.ts を再生成し、他作業の差分を確認する。
- [x] Step 16（FR1, NFR3）API Refactor。設定変更時のキャッシュ無効化と再取得を整理し、旧要求の互換性と型を再確認する。
- [x] Step 17（FR1–FR8, NFR3）画面 Red。vcsMappingsKinds.test.tsx、HomeEditor.test.tsx、session/ChangesTab.test.tsx に設定保存、複数案、レビュー操作のテストを追加する。
- [x] Step 18（FR1–FR8, NFR3）画面 Green。settings/pages/vcs.tsx で同居時の Git・Jujutsu・除外を選択可能にし、vcs/store.ts と CommitView.tsx に反映する。agents/HomeEditor.tsx と store.ts で起点指定・再利用・複数案を扱う。session/ChangesTab.tsx と既存のタスク操作画面で進捗、履歴、比較、復元、採用・取消、保持・破棄・キャンセル、失敗理由と残存先を表示する。新規文言は src/platform/locales/text の en.json と zh.json に登録する。
- [x] Step 19（FR1–FR8, NFR3）画面 Refactor。選択肢と操作可否の重複を整理し、設定変更時に既存タスクの実行先が変わらないことを再確認する。
- [x] Step 20（全要件）既存のテスト設定で対象テストを再実行し、生成型・翻訳・ビルドを検査する。起動したアプリで設定切替から2案の比較、採用・取消、再開、削除までを確認する。code-summary.md と traceability.json に結果、未検証点、要件とコード・テストの対応を記録する。

## Testing Contract

```json
{
  "version": 1,
  "methodology": "tdd",
  "source": "team",
  "ordering": "受け入れ条件を定め、それを検証するテストを先に書いて新しい挙動に対する失敗を確認し、実装後に再実行して成功を確認する。",
  "scope": "small-extension",
  "test_strategy": "minimal",
  "project_type": "brownfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: tdd\n- **Methodology evidence**: インタビューの第1問で、実装前に受け入れ条件とテストを用意する方針を選択した。\n- **Ordering**: 受け入れ条件を定め、それを検証するテストを先に書いて新しい挙動に対する失敗を確認し、実装後に再実行して成功を確認する。\n- 変更箇所に応じて、Rust は整形・Clippy・テスト、フロントエンドは型検査・Lint・整形・未使用コード検査・テスト・ビルドを行う。IPC 型変更時はバインディングを再生成する。\n- UI や実行時挙動の変更は、動作中のアプリで確認する。見た目の変更は PR に前後の画像を添える。"
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "tdd",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - Red: write the failing tests and record the failing command output.",
      "Data model / database behavior - Green: implement only enough behavior to pass.",
      "Data model / database behavior - Refactor: improve the implementation while tests stay green.",
      "Repository / data access - Red: write the failing tests and record the failing command output.",
      "Repository / data access - Green: implement only enough behavior to pass.",
      "Repository / data access - Refactor: improve the implementation while tests stay green.",
      "Business logic - Red: write the failing tests and record the failing command output.",
      "Business logic - Green: implement only enough behavior to pass.",
      "Business logic - Refactor: improve the implementation while tests stay green.",
      "API / endpoint - Red: write the failing tests and record the failing command output.",
      "API / endpoint - Green: implement only enough behavior to pass.",
      "API / endpoint - Refactor: improve the implementation while tests stay green.",
      "Frontend behavior - Red: write the failing tests and record the failing command output.",
      "Frontend behavior - Green: implement only enough behavior to pass.",
      "Frontend behavior - Refactor: improve the implementation while tests stay green.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:a3bf9824e95aaba3971ad91afed7505e20d3a3a8056c2873d8829ec9f3d9f60e",
  "contract_sha256": "sha256:10efb8250085f243f803e78ad752de9ef5a48eef857d855cc0bb42eef99ceaa5"
}
```
