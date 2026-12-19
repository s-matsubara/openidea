# コード生成計画 — U1

## Summary

macOS の手動登録ブラウザのアプリアイコンを既存デスクトップアプリの二つの表示箇所に追加する。承認済みの要件、ストーリー、操作仕様、コンポーネント、U1 とデリバリー計画を引き継ぐ。最小版の確認は U1 内の節目とする。

## 内部契約

ブラウザ一覧と起動の契約を維持する。デスクトップ IPC にアイコン用の非同期要求を追加し、既存一覧の手動登録項目 ID を渡す。ネイティブ側で現在の登録先を照合し、macOS の対象登録についてのみ PNG を返す。取得不能・対象外は画像なしとして扱い、IPC 自体の失敗も表示側で代替表示に落とす。画面から任意のパスを渡さない。生成バインディングを使う。

BrowserRegistration の registrationId、displayName、applicationLocation は既存登録に対応する。BrowserIconEntry の registrationTargetKey、registrationId、acquisitionState、image は設計どおり起動中のメモリに保持する。同じ登録先への処理中の要求を共有し、成功・失敗の結果を再利用する。登録変更後は新しい登録先から取得し、古い応答を反映しない。再起動後は必要時に取得し直す。

## Implementation Steps

- [ ] Step 1 — 既存の Tauri コマンド、AppKit の PNG 取得、Web 機能の二つの表示経路とテスト構成を確認する。既存テストランナーが使えることを確認してから Red に進む（US1.1、US1.2）。
- [ ] Step 2 — Red。Rust のアイコン取得と IPC のテストを先に書く。現在の登録照合、自動検出・対象外 OS の除外、成功・失敗・重複要求、変更時の失効を確認し、新しい挙動の失敗を記録する（US1.1、US1.2）。
- [ ] Step 3 — Green / Refactor。既存の macOS アイコン取得経路を調べて再利用できる処理を使い、登録照合、キャッシュと非同期 IPC を実装する。生成バインディングを更新し、テストを再実行する（US1.1、US1.2）。
- [ ] Step 4 — Red → Green → Refactor。手動登録済みブラウザのエディタ表示について、代替表示から取得済み画像への切替をテスト先行で実装する。macOS の実アプリで意図した項目 ID のアイコンが表示されることを先に確認し、手順と結果を記録する。スクリーンショットは任意（US1.1）。
- [ ] Step 5 — Red → Green → Refactor。既存のテスト構成でメニュー、対象外 OS と失敗時の代替表示、自動検出項目の維持、新規登録と次回起動時の取得、既存の操作とアクセシブル名を検証する。開いているメニューは取得成功を次回表示で反映し、画像描画失敗はその場で行とフォーカスを保って代替表示に切り替える。画像は既存枠に色、余白、縦横比を保って収める（US1.1、US1.2）。
- [ ] Step 6 — 実装後に単位テストと承認済みのローカル検証を行う。macOS 実アプリで両方の表示箇所と再起動なしの新規追加を確認する。要件・ストーリーとの対応と検証結果を記録する（US1.1、US1.2）。

## Testing Contract

```json
{
  "version": 1,
  "methodology": "tdd",
  "source": "team",
  "ordering": "受け入れ条件を定め、それを検証するテストを先に書いて新しい挙動に対する失敗を確認し、実装後に再実行して成功を確認する。",
  "scope": "classic",
  "test_strategy": "standard",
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
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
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
  "input_sha256": "sha256:7f32c6b7eaa7d077d9d51644567b3778b88c8db60cedc7638e0a45dd4556fb97",
  "contract_sha256": "sha256:f79e8a9ee9a13e07f97c9251b0d2391a82b2ec857c137891f47fedc69009508b"
}
```
