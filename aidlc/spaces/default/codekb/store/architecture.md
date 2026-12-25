# アーキテクチャ

## Architecture Analysis

### System Overview

React のワークベンチ、Tauri デスクトップアダプタ、Rust のドメインクレートで構成する。別プロセスの `openidea-server` も共有ホスト API を提供する。ローカルブラウザの登録と起動はデスクトップ専用コマンドに置かれている。

### Architectural Style

デスクトップ側は機能別クレートに分割した構成。Web 機能はネイティブ操作を IPC 越しに呼び、フロントエンド側で HTML エディタの拡張を登録する。

### Component Relationships

ブラウザ設定とエディタは `useBrowsers` の状態を共有する。Tauri の Web コマンドは `ide-web` の検出・登録を呼び分ける。

### Data Flow

`loadBrowsers` が Web 機能の起動時、ウィンドウのフォーカス時、設定変更後に `webBrowsers` を呼び、Zustand の `useBrowsers` を更新する。Tauri 以外または machine route がある場合は読み込まない。`WebEditor` は HTML と HTML 系テンプレートのエディタにブラウザボタンを描画する。`browserIcon(id)` は `browser-${id}` がアイコンレジストリにあればそれを返し、なければ `web` を返す。`Open In › Browser` も同じ関数を使用する。根拠は `src/features/web/browsers.ts:27`、`src/features/web/WebEditor.tsx:22`、`src/features/web/index.ts:66`、`src/ui/icons.tsx:534`。

### Key Design Decisions

`BrowserSettings` はローカル Tauri かつ macOS のとき「Add Browser…」を有効にする。`web_browser_add` はネイティブダイアログで `.app` を選び、`BrowserRegistry::add` に渡す。レジストリはバンドル情報を検証してパスを正規化し、重複を除き、`custom:<UUID>` を付けてデスクトップのデータディレクトリにある `local-browsers.json` に保存する。追加・削除後は登録一覧とブラウザ一覧を再取得する。移動・削除済みの登録は設定画面に残り、エディタ用の一覧から除外される。根拠は `src/features/web/BrowserSettings.tsx:14`、`src-tauri/src/commands/web.rs:54`、`crates/ide-web/src/registrations.rs:24`。

### Improvement Opportunities

`src-tauri/src/xcode_icon.rs` は macOS の AppKit `NSWorkspace::iconForFile` でバンドルから画像を取得し、64 px PNG を data URL にする。`xcode_app_icon` はブロッキング処理を別スレッドに委譲する。フロントエンドは画像が得られるまで組み込みグリフを使用する。PNG 描画部分は関連する実装例で、Xcode 固有のパス発見とプロセス内で一度だけ取得する `OnceLock` は対象が複数で再検出されるブラウザにはそのまま適用できない。根拠は `src-tauri/src/xcode_icon.rs:34`、`src-tauri/src/commands/app.rs:553`、`src/features/app/NewProject.tsx:186`。

後続の設計では、既知ブラウザと登録済みブラウザのパスの解決を起動経路と揃え、画像の取得失敗が一覧や起動に波及しない境界を確認する。`IconButton` はアイコン名を受け取る設計のため、アプリ画像を描画する箇所、読み込み失敗時の扱い、既存のアクセシブル名を維持する方法を決める。メニューも現在のフォールバック関数の利用先であり、エディタ以外へ表示変更を波及させるかは後続工程で判断する。

## Interaction Diagrams

```mermaid
sequenceDiagram
    participant S as ブラウザ設定
    participant T as Tauri Web コマンド
    participant R as ブラウザレジストリ
    participant B as ブラウザ一覧ストア
    participant E as HTML エディタ
    S->>T: アプリ追加
    T->>R: 選択された app を登録
    S->>T: ブラウザ一覧を再取得
    T->>R: 既知ブラウザと有効な登録を列挙
    R-->>T: ID と表示名
    T-->>B: 一覧を更新
    B-->>E: ブラウザボタンを再描画
    E->>T: 保存後に URL とブラウザ ID を渡す
    T->>R: ブラウザを起動
```

設定からアプリを追加すると、レジストリを参照して一覧を更新する。エディタが一覧からボタンを描画し、利用者が押すと保存後に指定のブラウザを起動する。

## エージェントの作業分離

新規タスク画面がブランチと worktree の一覧を取得し、ホストが AgentManager に処理を渡す。単独作成と一括作成は別経路で、どちらも ide-agent の worktree モジュールから ide-vcs を使う。別系統の jj 管理画面からはホスト経由で同じ ide-vcs の workspace 操作を呼べる。
