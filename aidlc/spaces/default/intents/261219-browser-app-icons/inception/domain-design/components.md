# ブラウザアイコンのドメイン設計

入力は `requirements.md`、`stories.md`、既存の `architecture.md` と `component-inventory.md`、および `team-practices.md`。詳細モックアップの操作仕様を引き継ぐ。

```yaml
components:
  - name: BrowserPresentation
    summary: エディタとメニューにブラウザを表示する
    behaviour: 一覧を先に表示し、既存一覧の項目 ID を基準に手動登録項目だけのアイコンを別要求で受け取る。取得中と失敗時は既存の代替表示を使う。
    responsibilities: [表示状態、代替アイコン選択、メニュー表示時の画像確定]
    depends_on:
      - {component: BrowserRegistry, interaction: ブラウザ一覧と起動, style: async}
      - {component: BrowserAppIcons, interaction: 手動登録ブラウザの画像要求, style: async}
    dependents: []
    entities: []
  - name: BrowserAppIcons
    summary: 手動登録ブラウザのアプリアイコンを解決する
    behaviour: 要求された項目 ID を現在の登録情報で照合し、macOS の手動登録先だけを取得対象にする。成功・失敗は起動中のメモリに保持し、同じ登録先への重複要求は共有する。
    responsibilities: [登録先の解決、macOS での画像取得、起動中の結果管理]
    depends_on:
      - {component: BrowserRegistry, interaction: 手動登録先の解決, style: sync}
    dependents:
      - {component: BrowserPresentation, interaction: 手動登録ブラウザの画像要求}
    external_dependencies:
      - {name: macOS AppKit, kind: other, purpose: アプリアイコン取得}
    entities:
      - name: BrowserIconEntry
        identifier: registrationTargetKey
        attributes: [registrationTargetKey, registrationId, acquisitionState, image]
        references:
          - {entity: BrowserRegistration, owned_by: BrowserRegistry, relationship: 画像を取得した登録先に対応する}
  - name: BrowserRegistry
    summary: ブラウザ登録と起動先を管理する既存の境界
    behaviour: 自動検出と手動登録を区別し、利用できない登録先は既存の一覧規則に従う。
    responsibilities: [一覧、手動登録先の照会、ブラウザ起動]
    depends_on: []
    dependents:
      - {component: BrowserPresentation, interaction: ブラウザ一覧と起動}
      - {component: BrowserAppIcons, interaction: 手動登録先の解決}
    entities:
      - name: BrowserRegistration
        identifier: registrationId
        attributes: [registrationId, displayName, applicationLocation]
```

## Component Diagram

```mermaid
flowchart LR
    BrowserPresentation -->|一覧と起動| BrowserRegistry
    BrowserPresentation -->|アイコン要求| BrowserAppIcons
    BrowserAppIcons -->|登録先解決| BrowserRegistry
```

テキスト版。表示は一覧・起動を登録管理に、画像をアイコン取得に要求する。アイコン取得は登録管理に登録先を照会する。

## Component Summary

| Component | Purpose | Depends On | Dependents | Entities Owned |
| --- | --- | --- | --- | --- |
| BrowserPresentation | エディタとメニューの表示 | BrowserRegistry、BrowserAppIcons | なし | なし |
| BrowserAppIcons | 取得と起動中の結果管理 | BrowserRegistry | BrowserPresentation | BrowserIconEntry |
| BrowserRegistry | 既存の登録、一覧、起動 | なし | BrowserPresentation、BrowserAppIcons | BrowserRegistration |

## Entity Ownership

画面は既存一覧の項目 ID を使って手動登録項目だけを要求する。取得側もその ID を現在の登録情報に照合し、手動登録が存在する場合だけ登録先を解決する。同じアプリが自動検出と手動登録の両方に並んでも、表示と応答の対応付けは項目 ID ごとに行う。エディタとメニューの両方で、自動検出項目は従来の組み込みアイコンを維持し、手動登録項目だけが取得結果を使う。

| Entity | Owning Component | Identifier | Attributes | References |
| --- | --- | --- | --- | --- |
| BrowserRegistration | BrowserRegistry | registrationId | registrationId、displayName、applicationLocation | なし |
| BrowserIconEntry | BrowserAppIcons | registrationTargetKey | registrationTargetKey、registrationId、acquisitionState、image | BrowserRegistration |

## External Dependencies

| Component | Dependency | Kind | Purpose |
| --- | --- | --- | --- |
| BrowserAppIcons | macOS AppKit | OS API | アプリの画像取得。既存 Xcode 向け実装を再利用候補とする |

## Rationale

| Component | 分ける理由 |
| --- | --- |
| BrowserPresentation | ウィンドウ内の表示状態とフォーカスの責務を持つ。開いているメニューでは取得成功を次回表示で適用し、画像描画失敗はその場で代替表示に切り替える。 |
| BrowserAppIcons | OS 固有の取得と起動中のメモリ管理を集約する。登録先が変わったときは旧結果を適用せず、新しい登録先から取得する。 |
| BrowserRegistry | 既存の登録と起動の規則を所有し、ファイルの場所は画面から受け取った任意のパスで解決せず、現在の登録情報から得る。 |

一覧データと更新通知に画像を載せる案も可能だが、別要求なら取得の失敗・遅延を一覧から切り離せ、既存一覧の契約変更を抑えられる。別要求の分だけ取得状態と失効を管理する。対象の変更はこの境界内で引き返せる。
