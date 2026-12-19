# 確認した必須事項と禁止事項

## Mandated

- ALWAYS フォークのリリースは `main` から対象タグを指定して手動実行する。
- ALWAYS UI または実行時の挙動が変わるときは、動作中のアプリで確認する。

## Forbidden

- NEVER タグの push で起動するリリーストリガーを復活させる。
- NEVER 生成済みの `src/bindings.ts` を手編集する。
