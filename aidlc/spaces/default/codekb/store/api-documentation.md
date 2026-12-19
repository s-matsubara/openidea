# API とデータ契約

## デスクトップ IPC

`src-tauri/src/commands/web.rs` で宣言する。フロントエンドは生成済みバインディングを `src/platform/ipc` 経由で利用する。

| コマンド | 入出力と役割 |
| --- | --- |
| `web_browsers` | 引数なし。既知ブラウザと有効なカスタム登録の `Browser[]`。要素は `id` と `name`。パスと画像データは一覧に含まれない。 |
| `web_browser_registrations` | 引数なし。追加登録の `id`、`name`、`path`、`available`。 |
| `web_browser_add` | 引数なし。ネイティブ選択ダイアログを開く。選択がなければ登録しない。macOS 専用。 |
| `web_browser_remove` | `id` でローカル登録を削除。 |
| `web_open` | URL と任意のブラウザ ID。ID 省略時は既定ブラウザ。 |

コマンドは `IdeResult` で結果を返す。検出・登録・起動でファイル操作を行う箇所は `blocking` で移譲している。

## 共有ホスト API

`ide-host::ops::web::web_url` は指定ファイルを開く組み込みサーバーの URL を返す。エディタ側は `file.save`、URL 取得、`web_open` の順に実行する。組み込みサーバーはループバックで稼働する。アイコン表示に、このサービスへのリクエストは現状ない。
