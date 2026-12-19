## Developer Code Scan Results

### Scan Coverage

- **Analyzed deeply**
  - `src/features/web/BrowserSettings.tsx`
  - `src/features/web/browsers.ts`
  - `src/features/web/WebEditor.tsx`
  - `src/features/web/index.ts`
  - `src-tauri/src/commands/web.rs`
  - `src-tauri/src/xcode_icon.rs`
  - `crates/ide-web/src/browsers.rs`
  - `crates/ide-web/src/registrations.rs`
- **Skimmed only**: `src/editor/`、`src/platform/`、`src/ui/`、`src-tauri/`、`crates/`、`java/`、`mobile/`、`docs/`、`e2e/`、`perf/`、`evals/`、`plugins/`、`sdk/`、`wit/`、`languages/`、`fixtures/`、`scripts/`、`smoke/`。周辺の UI、選択したテスト、依存宣言、ワークフローも参照した。
- **Left out**: AI-DLC 自身の設定と実行記録、ビルド出力、インストール済み依存、ベンダーコピー。生成済みバインディングは解析対象外。

### Packages Found

`openidea` の React WebView と Tauri シェル、Cargo ワークスペース内の `ide-web`、`ide-host`、`ide-core` が今回の主な構成。クレート群には言語、LSP、DAP、VFS、SSH、プラグインなどの領域もある。Web 機能の外は構成の確認まで。

### Build System

`package.json` の pnpm/Vite とルート `Cargo.toml` の Cargo ワークスペース。Tauri がデスクトップのアダプタ、`ide-web` が検出・登録・起動、`ide-host` が共有ホストとして機能する。

### APIs Discovered

`web_browsers`、`web_browser_registrations`、`web_browser_add`、`web_browser_remove`、`web_open` はデスクトップ専用。URL 生成の `web_url` は共有ホスト側。ブラウザ一覧に使用する `Browser` は `id` と `name` を持ち、アプリパスは検出とレジストリの層に残る。

### Frameworks & Libraries

React 19、Zustand 5、Vite 8、Tauri 2.13、Rust 2024 edition。AppKit は Xcode アイコン実装で利用済み。いずれもマニフェスト上の宣言。

### Test Coverage

Vitest、Playwright と Cargo テストの入口を確認した。登録と起動は UI・Rust 両側にテストがある。テスト実行やカバレッジ測定は行っていない。

### Code Quality Indicators

型検査・Oxlint・Oxfmt・Knip のコマンドがある。PR チェックは検証の記述を確認し、リリースは手動起動。

### Technical Debt Signals

ブラウザアイコンを追加する場合、アイコン名だけを受け取る UI と、パスを運ばない一覧契約の間に表示用の境界が必要になる。画像取得はブラウザ検出や起動とは別の失敗条件を持つ。

## Handoff Summary

### 現在の表示

`loadBrowsers` が Web 機能の起動時、ウィンドウのフォーカス時、設定変更後に `webBrowsers` を呼び、Zustand の `useBrowsers` を更新する。Tauri 以外または machine route がある場合は読み込まない。`WebEditor` は HTML と HTML 系テンプレートのエディタにブラウザボタンを描画する。`browserIcon(id)` は `browser-${id}` がアイコンレジストリにあればそれを返し、なければ `web` を返す。`Open In › Browser` も同じ関数を使用する。根拠は `src/features/web/browsers.ts:27`、`src/features/web/WebEditor.tsx:22`、`src/features/web/index.ts:66`、`src/ui/icons.tsx:534`。

### 登録と起動

`BrowserSettings` はローカル Tauri かつ macOS のとき「Add Browser…」を有効にする。`web_browser_add` はネイティブダイアログで `.app` を選び、`BrowserRegistry::add` に渡す。レジストリはバンドル情報を検証してパスを正規化し、重複を除き、`custom:<UUID>` を付けてデスクトップのデータディレクトリにある `local-browsers.json` に保存する。追加・削除後は登録一覧とブラウザ一覧を再取得する。移動・削除済みの登録は設定画面に残り、エディタ用の一覧から除外される。根拠は `src/features/web/BrowserSettings.tsx:14`、`src-tauri/src/commands/web.rs:54`、`crates/ide-web/src/registrations.rs:24`。

`crates/ide-web/src/browsers.rs:66` の `locate` は既知 ID ごとの候補を探索する。macOS では `/Applications`、ユーザーの `Applications` と Safari の Cryptex 側を対象にし、Windows は Program Files 等、Linux は `PATH` を探索する。検出用の `installed` はパスを返さず、起動用の `open` が同じ `locate` で解決する。カスタム登録の起動は `BrowserRegistry::open` が保持済みパスを使い、選択した ID を起動時に再検証する。

### 既存のアプリアイコン取得

`src-tauri/src/xcode_icon.rs` は macOS の AppKit `NSWorkspace::iconForFile` でバンドルから画像を取得し、64 px PNG を data URL にする。`xcode_app_icon` はブロッキング処理を別スレッドに委譲する。フロントエンドは画像が得られるまで組み込みグリフを使用する。PNG 描画部分は関連する実装例で、Xcode 固有のパス発見とプロセス内で一度だけ取得する `OnceLock` は対象が複数で再検出されるブラウザにはそのまま適用できない。根拠は `src-tauri/src/xcode_icon.rs:34`、`src-tauri/src/commands/app.rs:553`、`src/features/app/NewProject.tsx:186`。

### 利用者からの条件

今回の取得対象 OS は macOS。対象外 OS や取得失敗時は、従来のブラウザ別の組み込みアイコンを使い、該当アイコンがない場合は共通 Web アイコンを使う。

### 後続で確認する点

後続の設計では、既知ブラウザと登録済みブラウザのパスの解決を起動経路と揃え、画像の取得失敗が一覧や起動に波及しない境界を確認する。`IconButton` はアイコン名を受け取る設計のため、アプリ画像を描画する箇所、読み込み失敗時の扱い、既存のアクセシブル名を維持する方法を決める。メニューも現在のフォールバック関数の利用先であり、エディタ以外へ表示変更を波及させるかは後続工程で判断する。
