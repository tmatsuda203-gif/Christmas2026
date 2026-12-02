# 構成と変更の境界

既存のHTML・ID・見た目・演出を維持し、ブラウザーとCloudflareに依存しないルールを中心へ置く。ビルドや実行時パッケージは追加しない。

## ディレクトリの見方

機能を探すときはフォルダー、機能内の責務を探すときはファイル名を見る。機能ごとに共通の階層を増やさず、ルール・操作・接続・画面の依存方向はコードと検証で維持する。

```text
public/
  index.html
  content/                 エリア本文
  media/                   画像・イラスト
  css/                     共通・機能別のスタイル
  js/
    app.js                 唯一の起動点・依存の組み立て
    checklist/             確認事項の状態・同期・通信・画面
    areas/                 本文取得・選択状態・タブ
    walk-map/              地図設定・配置計算・描画
    effects/               空・季節の演出
    ui/                    写真操作・評価・掲載説明・操作パネル等
    shared/                ブラウザー・サーバー共通のルール
server/
  checklist/               確認事項のルール・操作・HTTP・保存先
functions/                 Pages APIの入口
scripts/                   検証・生成・ローカルプレビュー
```

`public/` はそのまま公開する。共通ルールを `public/js/shared/` に置くのは、ブラウザーから直接importできる配信範囲を保つため。サーバーもこの純粋なルールを参照し、内容を複製しない。`public/js/app.js` とルートのWorkerが具体的な依存を組み合わせ、サーバー専用のコードは `public/` の外へ置く。

HTMLとエリア本文の相対URLは `public/index.html`、CSSの `url(...)` は各CSSファイル、JavaScriptのimportは各モジュールを基準にする。CSS内の画像参照は `../media/`。検証ではサブディレクトリのモジュールとCSS内の参照も確認する。

## ブラウザー

`public/js/app.js` が唯一の起動点で、native ES modulesを読み込み、具体的な接続先と画面を組み合わせる。

| 責務 | ファイル | 依存してよいもの |
| --- | --- | --- |
| 入力のルール・制限 | `public/js/shared/checklist-rules.js` | JavaScriptの標準機能 |
| 並び順・表示用データの組み立て | `public/js/checklist/checklist-model.js` | データ |
| 操作・同期 | `public/js/checklist/checklist-controller.js` | model、注入されたgateway/cache/onChange |
| HTTP・端末保存 | `public/js/checklist/checklist-adapters.js` | fetch、localStorage、時計・待機 |
| DOM・編集フォーム・演出 | `public/js/checklist/checklist.js` | controller、model、エリア状態 |
| 選択中のエリアと変更通知 | `public/js/areas/area-state.js` | JavaScriptの標準機能 |
| 起動と依存の組み立て | `public/js/app.js` | 各機能と具体的なアダプター |

controllerからDOM、fetch、localStorageを直接呼ばない。外部接続はオブジェクトの関数として渡す。画面はcontrollerのsnapshotを描き、チェック・編集・同期を依頼する。

キャッシュは同じキー `christmas2026-checklist` に、次の区別を保って保存する。

```text
version: 1
items: サーバーで確定した一覧
pendingChecks: 未送信・未確定の {id, checked}
```

画面には確定一覧へ未送信操作・編集中の楽観的な変更を重ねた結果を渡す。チェックは再読み込み後にも復元し、サーバー取得後に再送する。古い配列形式のキャッシュは確定一覧として読み込み、新規操作として再送しない。旧版で未送信操作と確定一覧が混ざっていたキャッシュからは、その区別を復元できない。

チェックと項目の編集は同じ書き込みキューを使う。チェックの連打は未確定の最新値へまとめる。受信した一覧に存在しない項目への未送信チェックは除く。通信失敗時のチェックは保持し、項目の編集は取り消す。旧版と同じく、項目の追加・編集・削除は接続中だけ提供する。

エリア変更は `public/js/areas/area-state.js` の通知で連携する。ほかの機能のaria属性の変更を監視して状態を推測しない。タブ・操作パネルは本文取得前に初期化し、本文はエリアごとに取得完了した時点で評価・地図・ギャラリーを初期化する。失敗時の再試行はそのエリアだけを対象にする。遅れて別エリアが届いても、表示中の場所へ繰り返しスクロールしない。

地図の座標計算・配置・SVG文字列は `public/js/walk-map/walk-map-layout.js`、DOMから店舗を読む処理とSVGの取り付けは `public/js/walk-map/walk-map.js` に置く。最新情報・確認事項のスタイルは `public/css/updates.css`、全体の基礎スタイルは `public/css/style.css` に置く。写真・店舗カードの本文構造は従来のまま。

確認事項の進捗値とtransitionは `.checks-progress` 自身だけに置き、`--checks-progress` は `inherits: false` で登録する。祖先のカードで進捗をアニメーションさせると、キャラを含む子孫にも各フレームの値が継承されるため。再取得・保存応答・高さ再計算で進捗値や行の表示状態が変わらない場合は、styleとhidden属性を書き直さない。跳ねる・揺れる演出と進捗アニメーションは維持する。継承を無効にした登録プロパティでスタイル再計算の範囲を狭められることは [MDNのプロパティ登録の説明](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Properties_and_values_API/Registering_properties) を参照。

予定一覧とディナー比較は `public/js/ui/plan-overview.js` が各エリアの本文取得後に生成する。時刻・店舗の条件は既存DOMから読み、別のデータや店舗別処理を増やさない。`public/js/app.js` でハッシュ位置の復元・背景再計算より先に接続し、比較欄を開くときも背景を再計算する。スタイルは `public/css/plan-overview.css` にまとめる。

## サーバー

```text
Pages Function / Workers入口
  → HTTP受付（checklist-http.js）
    → 操作のユースケース（checklist-service.js）
      → 項目のルール（checklist-domain.js、共有checklist-rules.js）
      → repository.update(transform)という保存の契約
```

`update` は保存されている一覧を読み、操作を適用し、更新を確定する境界。HTTPや項目のルールにCloudflareの保存APIを書かない。ID生成・乱数はユースケースへ渡し、ストレージのトランザクション再試行時には同じ生成値を使う。

### 現在のKVとの互換性

`CHECKLIST_STORE` バインディングがなければ、従来の `CHECKS` とキー `checklist` を使う。データ形式と `/api/checklist` のURLは維持する。KVアダプターは `writeIntervalMs: 1100` を返し、ブラウザー側は前の保存応答からその間隔を空ける。

KVでは複数端末のread-modify-writeを原子的に確定できない。ブラウザーのキューと間隔調整はその端末内の対策であり、複数端末の同時更新を保証しない。KVアダプターを使っている間はこの制約が残る。

### 原子的に更新する保存先

`server/checklist/checklist-object.js` の `ChecklistStore` はDurable Objectのトランザクションで更新する。`CHECKLIST_STORE` があれば入口から固定名 `shared-checklist` のObjectへGET・POSTの両方を渡す。読み取りも同じObjectを使い、更新後の表示に古いKVを混ぜない。

初回だけKVの既存一覧をObjectへコピーする。以後はObjectが正本となり、再起動でKVを再インポートしない。KVの既存データは削除・更新しない。保存先の変更はコードの公開だけでは有効にならない。

本番への接続手順は以下のとおり。今回の変更では実行していない。

1. 現在の `/api/checklist` の一覧を退避し、切り替え中の編集を止める。
2. `wrangler.checklist.jsonc` の既存KV namespace IDを確認し、`npx wrangler deploy --config wrangler.checklist.jsonc` で専用Worker `christmas-checklist-store` を作成する。
3. Pagesの設定でDurable Objectのバインディング `CHECKLIST_STORE` を追加し、専用Workerの `ChecklistStore` を選ぶ。従来のKVバインディング `CHECKS` も残す。Pagesを再デプロイする。
4. 初回GETの一覧が退避した一覧と一致することを確認し、別端末のチェックと再読み込みを確認して編集を再開する。

Workers側の `wrangler.jsonc` でサイトを配信する場合は、専用Workerの作成後に以下をその設定へ追加してから公開する。既存設定には自動追加していない。

```json
"durable_objects": {
  "bindings": [{
    "name": "CHECKLIST_STORE",
    "class_name": "ChecklistStore",
    "script_name": "christmas-checklist-store"
  }]
}
```

切り替え後にバインディングだけを外すと、古いKVの一覧へ戻ってしまう。戻す場合はObjectの最新一覧を退避してKVへ反映する移行を別途行う。

Cloudflareの仕様は [Pagesのバインディング](https://developers.cloudflare.com/pages/functions/bindings/)、[KVの書き込み制約](https://developers.cloudflare.com/kv/api/write-key-value-pairs/)、[Durable Objectsのトランザクション](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) を参照。

## 検証

```text
py -3 scripts/check_site.py
py -3 -B -m unittest discover -s scripts -p "test_*.py"
node scripts/check_interactions.cjs
node scripts/check_architecture.cjs
```

`npm test` は2つのJavaScriptチェックを実行する。Node.js 20以降を使う。パッケージのインストールは不要。

構造チェックはHTMLとモジュールの参照・exportを確認する。操作チェックは模擬DOMで、初期化順・タブ・フォーカス・写真・演出の起動条件・チェック項目を確認する。設計チェックは、DOMを使わず未送信操作の復元・再送、古い応答、編集との順序、入力検証、KV互換性、原子的な保存アダプターと初回インポートを検証する。

模擬DOMは描画エンジンではない。CSSの合成・ちらつきやCloudflare実環境でのトランザクション動作を検証したものとは扱わない。
