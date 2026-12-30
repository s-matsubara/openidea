<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src-tauri/icons/source/openidea-wordmark-dark.svg">
    <img src="src-tauri/icons/source/openidea-wordmark.svg" alt="OpenIDEA" height="56">
  </picture>
</p>

<p align="center">
  Jujutsu（jj）に対応した OpenIDEA のフォークです。
</p>

<p align="center">
  <a href="README.md">English</a> · 日本語
</p>

<p align="center">
  <a href="https://github.com/s-matsubara/openidea/releases"><b>ダウンロード</b></a>
  &nbsp;·&nbsp;
  <a href="https://openidea.sh">公式サイト</a>
  &nbsp;·&nbsp;
  <a href="https://openidea.sh/en/introduction">ドキュメント</a>
</p>

本家 OpenIDEA のデモ動画

https://github.com/user-attachments/assets/234dd54c-1255-4b3a-b35c-533d78d737c0

## このフォークについて

このフォークは、OpenIDEA を個人の開発環境に合わせてカスタマイズすることを目的としています。

主に Jujutsu（jj）への対応を進めていますが、その他にも自分の使いやすさを優先した機能の追加や変更を行います。

## 本家との違い

### Jujutsu 対応

- Jujutsu ツールウィンドウの「Log」で変更履歴とローカル・リモートのブックマークを確認できます。
- 「Workspaces」で同じリポジトリのワークスペースを一覧できます。
- IDE から Jujutsu のブックマークやタグをプッシュできます。

### 言語別の配色

IntelliJ IDEA で使っていたカラースキームを OpenIDEA でも使えるように、言語別の配色設定への対応を拡張しています。

カラースキーム（`.icls`）に定義された配色を反映するには、OpenIDEA 本体が各言語の配色項目に対応している必要があるため、私がよく使う言語を中心に対応を進めています。

### セキュリティアップデート

個人利用を前提としているため、互換性や既存機能への影響よりも、セキュリティ上のリスクの解消を優先する場合があります。

緊急度の高い脆弱性については、本家の対応を待たずに修正版をリリースすることがあります。

## ダウンロード

[フォーク版の GitHub Releases](https://github.com/s-matsubara/openidea/releases)

## プラグイン

プラグインにより、アクション、補完、クイックフィックス、ツールウィンドウ、カスタムエディター、
テーマ、ファイルアイコン、言語サポートを追加できます。プラグインはサンドボックス化された WebAssembly
コンポーネントとして動作し、テーマ、アイコンテーマ、言語サポートはコード不要で作成できます。

「Settings › Plugins」からインストールするか、`openidea-plugin new` で独自のプラグインを作成できます。
詳細は [Writing OpenIDEA plugins](https://openidea.sh/en/plugins/overview) を参照してください。
プラグイン API は現在プレビュー版です。

## 本家について

[l0ng-ai/openidea](https://github.com/l0ng-ai/openidea)

## ライセンス

[Apache 2.0](LICENSE)。同梱されているサードパーティ製アセットは [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) に記載されています。

<sub>JetBrains とは関係ありません。IntelliJ IDEA は JetBrains s.r.o. の商標です。</sub>
