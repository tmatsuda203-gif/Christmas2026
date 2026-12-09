# 構成と変更の境界

既存のHTML・ID・見た目・演出を維持し、ブラウザーとCloudflareに依存しないルールを中心へ置く。ビルドや実行時パッケージは追加しない。

## ディレクトリの見方

機能を探すときはフォルダー、機能内の責務を探すときはファイル名を見る。機能ごとに共通の階層を増やさず、ルール・操作・接続・画面の依存方向はコードと検証で維持する。

```text
public/
  index.html               リスト（旧サイト）
  day/                     12/23をつくる（ツリーの画面。トップを開くと最初に表示）
  content/                 エリア本文
  media/                   画像・イラスト
  css/                     共通・機能別のスタイル
  js/
    app.js                 唯一の起動点・依存の組み立て
    checklist/             確認事項の状態・同期・通信・画面
    schedule/              一日の流れの状態・同期・通信
    areas/                 本文取得・選択状態・タブ
    walk-map/              地図設定・配置計算・描画
    effects/               空・季節の演出
    ui/                    写真操作・評価・掲載説明・操作パネル等
    shared/                ブラウザー・サーバー共通のルール
server/
  checklist/               確認事項のルール・操作・HTTP・保存先
  schedule/                一日の流れのルール・HTTP・保存先
  tabelog/                 12/23をつくる用：食べログ店舗ページの読み取り・HTTP・KVキャッシュ
  day-plans/               12/23をつくる用：2人の確定内容と共有の店のルール・HTTP・保存先
  auth/                    共通パスワード・セッション・アクセス制御
functions/                 Pagesの認証ミドルウェア・APIの入口
scripts/                   検証・生成・ローカルプレビュー
worker.js                  Workersで配信する場合の入口
checklist-worker.js        Durable Object（ChecklistStore・DayPlansStore）専用Worker
```

日付と2人の名前は `public/js/shared/site-config.js` が唯一の置き場所で、ブラウザーとサーバー（`server/auth/access.js` の翌朝の時刻、`server/day-plans/` の枠）がimportする。HTMLの固定文言は `data-site-*` のテンプレートとして持ち、`scripts/apply_site_config.py` が書き込み、`check_site.py` がずれを検出する（実行時の差し込みはしない）。

`public/` はそのまま公開する。共通ルールを `public/js/shared/` に置くのは、ブラウザーから直接importできる配信範囲を保つため。サーバーもこの純粋なルールを参照し、内容を複製しない。`public/js/app.js` とルートのWorkerが具体的な依存を組み合わせ、サーバー専用のコードは `public/` の外へ置く。

HTMLとエリア本文の相対URLは `public/index.html`、CSSの `url(...)` は各CSSファイル、JavaScriptのimportは各モジュールを基準にする。CSS内の画像参照は `../media/`。検証ではサブディレクトリのモジュールとCSS内の参照も確認する。

## ブラウザー

`public/js/app.js` が唯一の起動点で、native ES modulesを読み込み、具体的な接続先と画面を組み合わせる。

| 責務 | ファイル | 依存してよいもの |
| --- | --- | --- |
| 日付と2人の名前（サイトの設定） | `public/js/shared/site-config.js` | なし（データと導出値だけ） |
| 入力のルール・制限・2人それぞれの分 | `public/js/shared/checklist-rules.js` | `site-config.js`（2人の識別子） |
| 並び順・表示用データの組み立て | `public/js/checklist/checklist-model.js` | データ |
| 操作・同期 | `public/js/checklist/checklist-controller.js` | model、注入されたgateway/cache/onChange |
| HTTP・端末保存 | `public/js/checklist/checklist-adapters.js` | fetch、localStorage、時計・待機 |
| DOM・編集フォーム・演出 | `public/js/checklist/checklist.js` | controller、model、エリア状態 |
| 選択中のエリアと変更通知 | `public/js/areas/area-state.js` | JavaScriptの標準機能 |
| 一日の流れの入力ルール・並び順 | `public/js/shared/schedule-rules.js` | `checklist-rules.js`（エリア一覧） |
| 一日の流れの応答検証・楽観的な変更 | `public/js/schedule/schedule-model.js` | shared rules |
| 一日の流れの操作・同期 | `public/js/schedule/schedule-controller.js` | model、注入されたgateway/cache |
| 一日の流れのHTTP・端末保存 | `public/js/schedule/schedule-adapters.js` | fetch、localStorage、時計・待機 |
| 一日の流れのDOM・編集フォーム・本文時刻の表示 | `public/js/ui/plan-overview.js` | 一日の流れのcontroller、shared rules |
| 起動と依存の組み立て | `public/js/app.js` | 各機能と具体的なアダプター |

controllerからDOM、fetch、localStorageを直接呼ばない。外部接続はオブジェクトの関数として渡す。画面はcontrollerのsnapshotを描き、チェック・編集・同期を依頼する。

キャッシュは同じキー `christmas2026-checklist` に、次の区別を保って保存する。

```text
version: 1
items: サーバーで確定した一覧
pendingChecks: 未送信・未確定の {id, checked}
```

画面には確定一覧へ未送信操作・編集中の楽観的な変更を重ねた結果を渡す。チェックは再読み込み後にも復元し、サーバー取得後に再送する。古い配列形式のキャッシュは確定一覧として読み込み、新規操作として再送しない。旧版で未送信操作と確定一覧が混ざっていたキャッシュからは、その区別を復元できない。

チェックと項目の編集は同じ書き込みキューを使う。チェックの連打は未確定の最新値へまとめる。受信した一覧に存在しない項目への未送信チェックは除く。通信失敗時のチェックは保持し、項目の編集は取り消す。項目の追加・編集・削除は接続中だけ提供する。

エリア変更は `public/js/areas/area-state.js` の通知で連携する。ほかの機能のaria属性の変更を監視して状態を推測しない。タブ・操作パネルは本文取得前に初期化し、本文はエリアごとに取得完了した時点で評価・地図・ギャラリーを初期化する。失敗時の再試行はそのエリアだけを対象にする。遅れて別エリアが届いても、表示中の場所へ繰り返しスクロールしない。

地図の座標計算・配置・SVG文字列は `public/js/walk-map/walk-map-layout.js`、DOMから店舗を読む処理とSVGの取り付けは `public/js/walk-map/walk-map.js` に置く。最新情報・確認事項のスタイルは `public/css/updates.css`、全体の基礎スタイルは `public/css/style.css` に置く。

確認事項の進捗値とtransitionは `.checks-progress` 自身だけに置き、`--checks-progress` は `inherits: false` で登録する。祖先のカードで進捗をアニメーションさせると、キャラを含む子孫にも各フレームの値が継承されるため。再取得・保存応答・高さ再計算で進捗値や行の表示状態が変わらない場合は、styleとhidden属性を書き直さない。跳ねる・揺れる演出と進捗アニメーションは維持する。継承を無効にした登録プロパティでスタイル再計算の範囲を狭められることは [MDNのプロパティ登録の説明](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Properties_and_values_API/Registering_properties) を参照。

予定一覧とディナー比較は `public/js/ui/plan-overview.js` が各エリアの本文取得後に生成する。店舗の条件は既存DOMから読み、別のデータや店舗別処理を増やさない。`public/js/app.js` でハッシュ位置の復元・背景再計算より先に接続し、比較欄を開くときも背景を再計算する。スタイルは `public/css/plan-overview.css` にまとめる。

予定一覧だけは利用者が編集できる共有データを正本にする。本文の時刻付き見出しから作った予定はエリアごとの初期データ（`seed`）で、サーバーにそのエリアの予定がないときに1回だけ送る。`seed` はサーバー側で既存の予定を上書きしない。各予定は `{id, time: "HH:MM", label, icon, target?}` で、`target` は本文の見出しIDを指し、本文由来の予定にだけ付く。`edit` は時刻・名前・アイコンだけを変え、`target` は変えない。追加した予定のIDはサーバーで `エリア-plan-xxxxxxxx` を生成する。

controllerは1つを `app.js` で作り、全エリアの画面が `register(area, seed)` と `subscribe` で共有する。読み込み前は端末保存（キー `christmas2026-schedule`、`{version: 1, areas}`）の確定値、なければ本文の予定を表示する。サーバーの予定は時刻順で、編集はその場で表示に重ね、書き込みは1件ずつ送る。書き込み中の再取得と古い取得応答は反映しない。失敗した編集は取り消して案内を出す。編集はつながっているときだけ受け付け、未送信のまま端末に残さない。他の人の変更は、ページに戻ったとき・オンラインに戻ったときに取り込む。編集中の行に入力があれば、届いた変更で上書きしない。画面は行ごとに変更から0.6秒待って `edit` を依頼し（時刻の選択中の途中値をまとめるため）、内容が保存済みと同じなら送らない。編集欄を閉じるときは待機中の行をすぐ送り、未完成の行は捨てる。予定の変更・編集欄の開閉でページの高さが変わるため、背景を再計算する。

本文の見出し横のtimeは、対応する予定の時刻で表示を上書きする（textとdatetime）。予定がなくなったときは本文に書かれた元の時刻へ戻す。HTMLファイルは変更しない。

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

### 一日の流れ

`/api/schedule` は `worker.js` の `handleSchedule` → `server/schedule/schedule-http.js` → `schedule-domain.js`（共有 `schedule-rules.js`）→ `schedule-kv.js` の順に処理する。確認事項と同じ `CHECKS` のKVに、キー `schedule` で `{areas: {エリアID: 予定[]}}` を保存するため、Cloudflareの設定追加は不要。応答は `{areas, writeIntervalMs}`。徒歩・電車・車を分ける前に保存された予定のアイコン `transfer` は、KVの読み込みとブラウザーの応答・端末保存の読み込みで `upgradeScheduleAreas`（`schedule-rules.js`）が予定名から徒歩・電車・車に読み替え、次の書き込みで新しい値を保存する。ブラウザーは不正な予定を含む応答をまとめて捨てて「未接続」扱いにするため、アイコンなどの値を減らすときは同じように読み替えを用意する。追加する予定のIDはHTTP層でtransformの前に1回だけ作る。

KVを使うため、上記と同じく2台の端末がほぼ同時に保存すると片方の変更が失われることがある。`CHECKLIST_STORE` を接続しても一日の流れはKVのまま。原子的な更新が必要になったら、`repository.update(transform)` の契約を保ったまま保存アダプターを追加する。

### 原子的に更新する保存先

`server/checklist/checklist-object.js` の `ChecklistStore` はDurable Objectのトランザクションで更新する。`CHECKLIST_STORE` があれば入口から固定名 `shared-checklist` のObjectへGET・POSTの両方を渡す。読み取りも同じObjectを使い、更新後の表示に古いKVを混ぜない。

初回だけKVの既存一覧をObjectへコピーする。以後はObjectが正本となり、再起動でKVを再インポートしない。KVの既存データは削除・更新しない。保存先の変更はコードの公開だけでは有効にならない。

本番への接続手順は以下のとおり。コードを公開しただけでは実行されない。

1. 現在の `/api/checklist` の一覧を退避し、切り替え中の編集を止める。
2. `wrangler.checklist.jsonc` の既存KV namespace IDを確認し、`npx wrangler deploy --config wrangler.checklist.jsonc` で専用Worker `christmas-checklist-store` を作成する。
3. Pagesの設定でDurable Objectのバインディング `CHECKLIST_STORE` を追加し、専用Workerの `ChecklistStore` を選ぶ。従来のKVバインディング `CHECKS` も残す。Pagesを再デプロイする。
4. 初回GETの一覧が退避した一覧と一致することを確認し、別端末のチェックと再読み込みを確認して編集を再開する。

Workers側の `wrangler.jsonc` でサイトを配信する場合は、専用Workerの作成後に、`durable_objects.bindings`（`DAY_PLANS_STORE` は記載済み）へ次の1件を追加してから公開する。`CHECKLIST_STORE` はまだ記載していない。

```json
{ "name": "CHECKLIST_STORE", "class_name": "ChecklistStore", "script_name": "christmas-checklist-store" }
```

切り替え後にバインディングだけを外すと、古いKVの一覧へ戻ってしまう。戻す場合はObjectの最新一覧を退避してKVへ反映する移行を別途行う。

Cloudflareの仕様は [Pagesのバインディング](https://developers.cloudflare.com/pages/functions/bindings/)、[KVの書き込み制約](https://developers.cloudflare.com/kv/api/write-key-value-pairs/)、[Durable Objectsのトランザクション](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) を参照。

## 検証

実行するコマンドはREADMEの「変更後の確認」を参照。ここでは各チェックが設計のどこを守っているかを記す。

構造チェック（`check_site.py`）はHTMLとモジュールの参照・exportを確認する。操作チェックは模擬DOMで、初期化順・タブ・フォーカス・写真・演出の起動条件・チェック項目と、一日の流れの共有値の表示・本文時刻の上書き・編集・追加・削除・入力中の保護を確認する。設計チェックは、DOMを使わず未送信操作の復元・再送、古い応答、編集との順序、入力検証、KV互換性、原子的な保存アダプターと初回インポート、一日の流れの初期データ・並び順・入力検証・楽観的な変更・KV保存を検証する。

模擬DOMは描画エンジンではない。CSSの合成・ちらつきやCloudflare実環境でのトランザクション動作を検証したものとは扱わない。

## サイト全体の認証

通常の環境変数`AUTH_ENABLED`が文字列`false`のときだけ認証をOFFにする。未設定・`true`・その他の値はON。切り替えは`access.js`内でリクエストごとに判定し、PagesとWorkersで共有する。OFFでもHTTPS・書き込みのOrigin検証・no-storeを維持し、ログイン画面へのアクセスはトップへ戻す。ONに戻したときは通常のSecret・セッション検証を再開する。

`server/auth/access.js`がログイン・ログアウトとリクエスト全体の認証を担当し、`session.js`がパスワード比較と7日間のHMAC署名付きセッションを扱う。認証後だけ既存APIや静的ファイルの処理へ渡す。ブラウザーの表示状態やlocalStorageを認証の根拠にしない。日本時間12/24 6:00（`MORNING_AT`）以降は、認証ONならセッションを一律に無効として扱い、ログイン画面の代わりに翌朝の絵（`public/morning.html`、スクリプト・フォームなし）を返す。判定はサーバーの時計で行う。

Pagesは`functions/_middleware.js`と`public/_routes.json`で全パスを通す。Workersは`worker.js`と`assets.run_worker_first: true`で同じ処理を使う。ログイン画面のテンプレートは`env.ASSETS`から直接読み、認証を再帰呼び出ししない。ログインHTMLとCSS以外の未認証リクエストは、HTMLナビゲーションならログインへ移動、それ以外は401で止める。Secret未設定時は503で閉じる。Pagesでは配信側のFail closed設定も必要。

パスワードと署名キーはCloudflareのSecretから渡す。CookieはHttpOnly・SameSite=Lax、HTTPSではSecure・__Host-。POST等はOrigin一致を必須とし、保護された応答にprivate/no-storeを付ける。新しいエンドポイントはこの認証境界の内側へ置く。補助的な失敗回数制限のMapは実行環境ローカルで、共有データの保存先とは分ける。

`scripts/check_auth.cjs`で両配信経路と署名・期限・改変・CSRF・ログアウトを検証する。`scripts/preview-auth.cjs`は同じWorkerをローカルHTTPへ接続し、Secretと共有データはプロセス内だけに保持する。

## ツリー画面の共有同期

`public/day/day-plans-sync.js` はDOMから独立した通信キュー・確定キャッシュ・未送信予定を管理する。`day-builder.js` は保存状態を画面へ表示し、端末保存失敗／競合時は確定画面へ進まない。取得とすべての共有更新は同じキューを使う。未送信の予定は確定値に重ねて表示し、接続後に再送する。リセット回数はサーバーでも確認して、古い予定による復活を防ぐ。

`DAY_PLANS_STORE` は専用Workerの `DayPlansStore` を指す。固定名 `shared-day-plans` のObjectが予定・店舗・マークを1つのdocumentとしてトランザクションで更新する。既存KVを初回だけ取り込み、再起動時には取り込まない。バインディングがなければGETのみ既存KVを読み、POSTは503で止める。KVアダプターの更新は互換テスト用で、本番入口からは使用しない。移行手順はREADMEの「ツリー画面の共有保存と移行」を参照。

予約チケットの下の確認事項（`public/day/day-checks.js`）はリストと同じ `/api/checklist` を使い、`public/js/checklist/` のcontroller・adapters・modelをそのまま組み合わせる（DOMだけをツリー画面用に持つ）。行のフリックは `public/day/day-flick.js` を予約チケットの行と共用し、剥がれる演出は `day-builder.js` の `peelOffOf` を渡して使う。1人の分の変更（`mark`）は、リストのチェック（`check`）と同じ未送信キューに入る（キーは項目と人の組。同じものの新しい操作が古いものに代わり、表示は古い順に重ねる）。初期データはHTMLに持たず、サーバーに一覧がないときだけ `index.html` から読む関数としてcontrollerへ渡す。読めないときは空の一覧を送らない。

`node scripts/check_day_plans.cjs` は通信失敗・端末保存失敗・再読み込み・再送・競合・実際の確定画面の分岐とObjectの同時更新を検証する。ブラウザーの描画とCloudflare本番の動作確認は別途必要。
