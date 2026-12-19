# Team-Level Rules

> This team's affirmed practices and corrections. Loaded after `org.md` as
> strict-additive guidance.
> Populated by the practices-discovery affirmation gate. Edit at the gate,
> not directly.

## Way of Working

- **Integration branch**: main
- **Changes reach main**: by pull request
- フォークの統合先は `main`。PR は一件につき一つの問題を扱い、差分を絞って検証結果を添える。今回の Inception 成果物は依頼どおり既存の jj change に置く。

## Walking Skeleton

今回の実装に進む際は、macOS のブラウザアプリからアイコンを取得し、エディタに表示できる最小版を先に作って動作を確認する。その後、対象外 OS や取得失敗時にブラウザ別の組み込みアイコンを表示し、それがなければ共通 Web アイコンを表示する経路を検証し、残りの対応を仕上げる。

## Testing Posture

- **Methodology**: tdd
- **Methodology evidence**: インタビューの第1問で、実装前に受け入れ条件とテストを用意する方針を選択した。
- **Ordering**: 受け入れ条件を定め、それを検証するテストを先に書いて新しい挙動に対する失敗を確認し、実装後に再実行して成功を確認する。
- 変更箇所に応じて、Rust は整形・Clippy・テスト、フロントエンドは型検査・Lint・整形・未使用コード検査・テスト・ビルドを行う。IPC 型変更時はバインディングを再生成する。
- UI や実行時挙動の変更は、動作中のアプリで確認する。見た目の変更は PR に前後の画像を添える。

## Guard Policy

<!-- Affirmed by the team. Mode: strict, relaxed, or off. Strict here holds for every intent, whatever one person asks in chat; relaxed or off here applies to every intent whose policy came from its scope, unless project.md or the person sets another; changing this line changes it. A section under the retired Change Control heading, written by an earlier release, is still read. -->

## Deployment

フォークのデスクトップアプリは GitHub Releases で配布する。公開時は `main` と新しいタグを順に push し、そのタグを指定して `release.yml` を `main` から手動実行する。今回の Inception に公開作業は含まれない。

## Code Style

Rust のドメイン処理は各 `ide-*` crate に置き、Tauri は接続層とする。フロントエンドの機能間連携はアクション・拡張点・サービスを使う。UI は CSS Modules とトークンに従い、表示文言を英語と中国語のカタログに登録する。生成済みバインディングは生成コマンドで更新する。
## Forbidden

<!-- Team-specific forbidden patterns -->

## Mandated

<!-- Team-specific mandates -->

## Corrections

<!-- Self-learning loop appends here. -->
