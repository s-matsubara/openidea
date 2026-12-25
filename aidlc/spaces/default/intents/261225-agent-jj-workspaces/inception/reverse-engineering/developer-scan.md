## Developer Code Scan Results

### Scan Coverage
- **Analyzed deeply**
  - crates/ide-agent/src/lib.rs
  - crates/ide-agent/src/worktree.rs
  - crates/ide-agent/src/backend_changes.rs
  - crates/ide-agent/src/swarm.rs
  - crates/ide-host/src/project.rs
  - crates/ide-host/src/ops/agent.rs
  - crates/ide-host/src/ops/vcs/commands.rs
  - crates/ide-vcs/src/jj.rs
  - crates/ide-vcs/src/repo.rs
  - src/features/agents/HomeEditor.tsx
  - src/features/agents/session/ChangesTab.tsx
  - src/features/vcs/jjWorkspaces.tsx
- **Skimmed only**: package.json、src/features/{agents,vcs,github} と関連 Rust テスト
- **Left out**
  - target/
  - node_modules/
  - dist/

### Packages Found
- `HomeEditor` が Git の情報を基に作業場所の候補を作り、`ChangesTab` が変更と試行間の比較を表示する。
- `AgentManager` がタスクの作業場所と基準コミットを保持し、`worktree` が作成、再利用、削除、差分、採用を担当する。
- `swarm.rs` はメンバーごとに作業場所とブランチを関連づけ、別ホストへの移動を調整する。
- `jjWorkspaces.tsx` と `ide-vcs/src/jj.rs` が jj 登録の一覧、作成、復旧、削除を扱う。

### Build System
Cargo と pnpm + Vite。`ide-host` が `ide-agent` に Git 有効設定と別 VCS の検出処理を渡す。`ide-agent` は `ide-vcs::Repo` を参照する。`.jj` と `.git` が同居すると `repo.rs:157` では jj が優先される。一方 `backend_changes.rs:21` は Git 有効時に Repo を発見するとプロバイダー探索を打ち切る。ここでの発見だけでは Git worktree の利用可否は決まらない。

### APIs Discovered
`ops/agent.rs` の `agent_checkout_branch` はブランチ名と作成フラグを取る。`agent_changes`、`agent_grouped_changes`、`agent_rollback_changes` がレビューを支え、`agent_accept_changes`、`agent_unaccept_changes`、`agent_swap_accepted_changes` が採用状態を変える。`ops/vcs/commands.rs` の `vcs_jj_workspaces`、`vcs_jj_add_workspace`、`vcs_jj_update_workspace`、`vcs_jj_remove_workspace` は別の公開操作。追加は名前、パス、起点を受け取り、更新と削除では想定した登録情報を照合する。

### Frameworks & Libraries
画面は React ^19.3.1、開発環境は Vite ^8.3.5、画面のテストは Vitest ^5.0.5（package.json の指定）。Rust の VCS 層は設定された jj 実行ファイルを利用する。workspace の登録にパスが含まれない環境を考慮し、更新・削除時には所在地を検証する。

### Test Coverage
`tests.rs:9775,10006,10222` は共有作業先の保護、一括分離・自動評価、採用案の切替を扱う。`jjWorkspaces.test.tsx` では登録操作と stale 状態を扱う。両者をつなぐ場合は同時開始、再起動後の再開、元の未確定編集と別タスクの保護、登録の差し替え、作成途中の失敗を検証したい。静的調査のみ。 カバレッジ設定は未調査。

### Code Quality Indicators
リポジトリの検査は pnpm lint と cargo clippy。今回 CI 定義は対象外。worktree.rs のコメントは並行作成、削除時の所有権チェックを説明する。

### Technical Debt Signals

| 操作 | 現在の依存と検討点 |
|---|---|
| 起動・再利用 | HomeEditor.tsx:184 は Git 情報を取得。lib.rs:2558,2815 は Git 設定を要求する。worktree.rs:238,345 は専用ブランチ、管理領域と共有リポジトリを前提とする。 |
| 並列比較 | lib.rs:2836,2890 は共通の起点から試行ごとに作業場所を作る。10745,10825 は評価用差分と作業場所にも依存する。ChangesTab.tsx:846,1006 は外部ログ登録と worktree 判定を使う。 |
| 差分・復元 | worktree.rs:639,705,2210 はタスク全体の差分、コミット、ターン開始状態を扱う。jj では作成時の基準と移動する作業先を別に保持する必要がある。 |
| 採用・取消 | worktree.rs:1036,1204 は適用前のファイルと適用記録を使う。変更全体の取り込みとは別に部分採用と元の編集保護を検討する。 |
| 後片付け | lib.rs:4721 と worktree.rs:527,554 は共有利用と自動実行の所有権を確認する。Git 管理領域に依存する印を jj にどう対応させるかは未決。 |
| 共同作業 | swarm.rs:360,417,1783 は作業指示や別マシンへの転送でブランチを使用。ローカルの分離機能だけでは移行できない。 |
| 周辺 UI | AgentsPhone.tsx:105 はブランチを表示。commitMessage.ts:280 は既に jj を選択できる。 |

## Handoff Summary
- **Intent-relevant finding**: ide-vcs/src/jj.rs:2340,2363,2403,2431 に登録の一覧、追加、復旧、削除がある。単独タスクの並行実行と複数案の一括生成は別の経路。
- **Risks / follow-up**: 元の作業を含む起点の選択、タスクの再開、workspace の所有権、stale 時の扱いを決める。自動評価、定期実行、別マシンへの転送は個別に対象を判断する。
