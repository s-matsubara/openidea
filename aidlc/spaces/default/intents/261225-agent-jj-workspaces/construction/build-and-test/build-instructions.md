# ビルド手順

Rust、Xcode 開発ツール、Node 22.22.2 以降の 22 系、pnpm、Git、jj を用意する。ルートで依存がなければ `rtk pnpm install --frozen-lockfile`。既存設定を使い、外部サービスは不要。

```sh
rtk pnpm build
rtk cargo build -p ide-host --bin openidea-server
```

型検査と Vite の終了、dist と target/debug/openidea-server の生成を確認する。リンク失敗時は空き容量と SDK、型の不一致は bindings の生成結果を調べる。テストは [対象手順](../code-generation/unit-test-instructions.md) に従う。
