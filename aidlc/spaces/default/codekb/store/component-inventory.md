# コンポーネント一覧

## ブラウザ設定と登録

`BrowserSettings` はローカル Tauri かつ macOS のとき「Add Browser…」を有効にする。`web_browser_add` はネイティブダイアログで `.app` を選び、`BrowserRegistry::add` に渡す。レジストリはバンドル情報を検証してパスを正規化し、重複を除き、`custom:<UUID>` を付けてデスクトップのデータディレクトリにある `local-browsers.json` に保存する。追加・削除後は登録一覧とブラウザ一覧を再取得する。移動・削除済みの登録は設定画面に残り、エディタ用の一覧から除外される。根拠は `src/features/web/BrowserSettings.tsx:14`、`src-tauri/src/commands/web.rs:54`、`crates/ide-web/src/registrations.rs:24`。

## ブラウザ検出と起動

`crates/ide-web/src/browsers.rs:66` の `locate` は既知 ID ごとの候補を探索する。macOS では `/Applications`、ユーザーの `Applications` と Safari の Cryptex 側を対象にし、Windows は Program Files 等、Linux は `PATH` を探索する。検出用の `installed` はパスを返さず、起動用の `open` が同じ `locate` で解決する。カスタム登録の起動は `BrowserRegistry::open` が保持済みパスを使い、選択した ID を起動時に再検証する。

## デスクトップ Web コマンド

`src-tauri/src/commands/web.rs` は Tauri IPC を公開し、デスクトップの `AppState.data_dir` から登録レジストリを構築する。契約の詳細は `api-documentation.md` に記録した。

## HTML エディタと Web アクション

`loadBrowsers` が Web 機能の起動時、ウィンドウのフォーカス時、設定変更後に `webBrowsers` を呼び、Zustand の `useBrowsers` を更新する。Tauri 以外または machine route がある場合は読み込まない。`WebEditor` は HTML と HTML 系テンプレートのエディタにブラウザボタンを描画する。`browserIcon(id)` は `browser-${id}` がアイコンレジストリにあればそれを返し、なければ `web` を返す。`Open In › Browser` も同じ関数を使用する。根拠は `src/features/web/browsers.ts:27`、`src/features/web/WebEditor.tsx:22`、`src/features/web/index.ts:66`、`src/ui/icons.tsx:534`。

## macOS アプリアイコンの既存実装

`src-tauri/src/xcode_icon.rs` は macOS の AppKit `NSWorkspace::iconForFile` でバンドルから画像を取得し、64 px PNG を data URL にする。`xcode_app_icon` はブロッキング処理を別スレッドに委譲する。フロントエンドは画像が得られるまで組み込みグリフを使用する。PNG 描画部分は関連する実装例で、Xcode 固有のパス発見とプロセス内で一度だけ取得する `OnceLock` は対象が複数で再検出されるブラウザにはそのまま適用できない。根拠は `src-tauri/src/xcode_icon.rs:34`、`src-tauri/src/commands/app.rs:553`、`src/features/app/NewProject.tsx:186`。

## エージェントの作業分離

- `HomeEditor` が Git の情報を基に作業場所の候補を作り、`ChangesTab` が変更と試行間の比較を表示する。
- `AgentManager` がタスクの作業場所と基準コミットを保持し、`worktree` が作成、再利用、削除、差分、採用を担当する。
- `swarm.rs` はメンバーごとに作業場所とブランチを関連づけ、別ホストへの移動を調整する。
- `jjWorkspaces.tsx` と `ide-vcs/src/jj.rs` が jj 登録の一覧、作成、復旧、削除を扱う。
