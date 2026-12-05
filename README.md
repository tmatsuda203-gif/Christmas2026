# 12月23日クリスマス

公開用のファイルは `public/` に置いている。ビルドや追加パッケージは不要で、Cloudflareではこれまでどおり `public/` を公開する。

ファイルは機能ごとにまとめる。本文は `public/content/`、画像は `public/media/`、スタイルは `public/css/`、JavaScriptは `public/js/`。JavaScript内は `checklist/`（確認事項）・`schedule/`（一日の流れの編集・共有）・`areas/`（エリア）・`walk-map/`（地図）・`effects/`（演出）・`ui/`（表示・操作）・`shared/`（共通ルール）に分け、起動点は `public/js/app.js` に置く。サーバー側の確認事項は `server/checklist/`、一日の流れは `server/schedule/`、検証・生成・プレビューは `scripts/` に置く。全体の配置と依存方向は [ARCHITECTURE.md](ARCHITECTURE.md) を参照。

確認事項はページ上で追加・編集・削除でき、チェックとあわせてサーバー側で共有する（共通パスワードでログインした人が編集できる）。本番はCloudflare Pages（christmas-date-2026.pages.dev）で、`functions/api/checklist.js` が `/api/checklist` を受ける。`worker.js` は入口の振り分け、`server/` はHTTP・項目のルール・保存アダプターを担当する。変更は `add`・`edit`・`delete`・`check` の操作としてPOSTする。従来のCloudflare KV（バインディング名 `CHECKS`、キー `checklist`）を引き続き使え、`CHECKLIST_STORE` を接続した場合はDurable Objectsで更新を確定する。KVバインディングはPagesのダッシュボード（設定 → バインディング）で `CHECKS` として追加する。`wrangler.jsonc` はWorkersで公開する場合の設定で、Pagesは読まない。責務の分割・キャッシュ形式・保存先の移行手順は [ARCHITECTURE.md](ARCHITECTURE.md) を参照。

`index.html` に書いた確認事項は、サーバーに一覧がまだないときの初期データ（初回に `seed` として送る）と、読み込み中の表示にだけ使う。一覧ができた後にHTMLを書き換えても本番には反映されないので、項目の変更はページの「編集」から行う。初期データの各 `li` には `data-check-area`（エリアパネルのid、全エリア共通は `all`）、checkboxに `data-check-id`、`span.check-face` に `data-character` を付ける。画面から追加した項目のキャラクター（snowman・reindeer・gingerbread・elf・polarbear・tree）は自動で割り当てる。追加先で直前に並ぶ項目（一覧の最後と、そのエリアのタブで最後に表示される項目）と同じキャラは選ばず、残りから使われている数が少ないものを選ぶ（同数ならランダム）。絵の原本は `public/media/characters/` の「名前-thinking.svg」（未確認）と「名前-happy.svg」（確認済み）。表示には両方を左右に並べた「名前.svg」を使い、チェック時は同じ画像の表示位置だけを切り替える。表情を変更・追加したら `py -3 scripts/build_check_faces.py` で表示用SVGを再生成する（通常の公開時にビルドは不要）。キャラクターを足すときは原本2枚を作り、再生成したうえで `public/css/updates.css` に同じ形の1行と `public/js/shared/checklist-rules.js` の `CHECKLIST_CHARACTERS` への追加を行う。

確認事項の欄はエリアタブの下にあり、選択中のエリアの項目と全エリア共通の項目だけを表示する。全エリア共通の項目を常に先頭へまとめ、それぞれのグループ内では元の順序を保つ。追加・エリア変更・共有データの再取得時にも同じ表示順を適用し、サーバーとキャッシュの保存順は変更しない。サーバーに届かないとき（ローカルの静的プレビュー等）は、最後に読み込んだ一覧をブラウザーの保存から表示し、チェックだけ端末に保存してつながったときに送り直す。この間は編集ボタンを出さない。

一日の流れ（各エリア冒頭のタイムライン）もページ上の「編集」から時刻・名前・アイコンの変更と予定の追加・削除ができ、サーバー側で共有する（共通パスワードでログインした人が編集できる）。`functions/api/schedule.js` が `/api/schedule` を受け、確認事項と同じKVバインディング `CHECKS` のキー `schedule` に全エリア分を保存する。Cloudflareの設定追加は不要。変更は `seed`・`add`・`edit`・`delete` の操作としてPOSTする。各エリアの初回表示時に本文の時刻付き見出しから作った予定を `seed` として送り、以後はサーバーの予定が正本になる。一覧ができた後に本文の時刻を書き換えても本番のタイムラインには反映されないので、時刻の変更はページの「編集」から行う。サーバーに届かないときは最後に読み込んだ予定（なければ本文の予定）を表示し、編集ボタンを出さない。

初回取得や共有データの更新では、項目IDを基準に既存の行とイラストを再利用し、変わった内容だけを更新する。チェックの保存は1件ずつ送り、連打中も最新の選択を表示・端末保存する。保存中の再取得と古い取得応答の反映を避け、遅い応答で表情が戻らないようにする。チェック操作ではイラストが跳ね、解除時は揺れる。進捗のアニメーションも維持し、OSやブラウザーで動きを減らす設定が有効な場合は演出を止める。

## 更新するファイル

| 内容 | ファイル |
| --- | --- |
| 日付・最新情報・確認事項・エリアのタブ | `public/index.html` |
| 最新情報・確認事項の件数表示・スクロール欄の高さ調整 | `public/js/ui/updates.js` |
| 確認事項の画面・エリア別の絞り込み・編集フォーム・演出 | `public/js/checklist/checklist.js` |
| 確認事項の状態投影・並び順 | `public/js/checklist/checklist-model.js` |
| 確認事項の操作・同期・未送信管理 | `public/js/checklist/checklist-controller.js` |
| 確認事項のHTTP・端末保存 | `public/js/checklist/checklist-adapters.js` |
| ブラウザー・サーバー共通の確認事項の制限 | `public/js/shared/checklist-rules.js` |
| 一日の流れの共有・同期・端末保存 | `public/js/schedule/schedule-controller.js`・`public/js/schedule/schedule-model.js`・`public/js/schedule/schedule-adapters.js` |
| ブラウザー・サーバー共通の一日の流れの制限（アイコン・件数・文字数・時刻形式） | `public/js/shared/schedule-rules.js` |
| エリアの選択状態・変更通知 | `public/js/areas/area-state.js` |
| 確認事項を保存するAPIの入口 | `functions/api/checklist.js`・`worker.js` |
| 確認事項のルール・ユースケース・保存 | `server/checklist/checklist-domain.js`・`server/checklist/checklist-service.js`・`server/checklist/checklist-kv.js`・`server/checklist/checklist-object.js` |
| 一日の流れを保存するAPIの入口・ルール・保存 | `functions/api/schedule.js`・`worker.js`・`server/schedule/` |
| 試作ページ（ツリーで一日をつくる・ふたりの軸） | `public/lab/day-builder.html`・`public/lab/day-builder.css`・`public/lab/day-builder.js`・`public/lab/day-skyline.js`（背景の街並み）・`public/lab/day-blizzard.js`（確定後の吹雪）・`public/lab/day-meteors.js`（流れ星・サンタ・流星群）・`public/lab/day-room.js`（「自分の靴下を選んでね」の部屋の絵）・`public/lab/day-stores.json`（本文の店。PCで `scripts/build_day_stores.py` が作る） |
| 試作ページの食べログ読み取り・2人の確定内容と共有の店のAPI | `functions/api/tabelog.js`・`functions/api/day-plans.js`・`worker.js`・`server/tabelog/`・`server/day-plans/`（手元のプレビューは `scripts/tabelog_preview.py`・`scripts/day_plans_preview.py` が同じルールで応答） |
| Durable Object専用Workerの設定 | `checklist-worker.js`・`wrangler.checklist.jsonc`（有効化は別途必要） |
| 六本木の予定・リンク評価・お店・写真の出典 | `public/content/roppongi.html` |
| 二子玉川の予定・リンク評価・お店・写真の出典 | `public/content/futakotamagawa.html` |
| 神宮外苑・表参道の予定・リンク評価・お店・写真の出典 | `public/content/jingugaien.html` |
| 丸の内・日比谷の予定・リンク評価・お店・イベント写真の出典 | `public/content/marunouchi.html` |
| 辰巳・台場の予定・タクシー移動・散歩マップ・スケート／店舗写真・出典 | `public/content/tatsumi-odaiba.html` |
| 色・文字・余白・レイアウト | `public/css/style.css` |
| 最新情報・確認事項・表情と進捗の演出 | `public/css/updates.css` |
| 全エリア共通のカフェカード・写真のレイアウト | `public/css/cafes.css` |
| 全エリア共通のイルミネーション・イベント写真 | `public/css/illuminations.css` |
| 散歩コース・店舗リンクの表示 | `public/css/routes.css` |
| 散歩マップの設定（範囲・道路・敷地・名所・ルート・案内カード） | `public/js/walk-map/walk-maps.js` |
| 散歩マップのDOM・店舗データの読み取り | `public/js/walk-map/walk-map.js` |
| 散歩マップの座標計算・配置・SVG文字列 | `public/js/walk-map/walk-map-layout.js` |
| 全エリア共通の掲載説明・更新日の連動 | `public/js/ui/publication.js` |
| ボタン・リンク・開閉・写真選択の共通スタイル | `public/css/controls.css` |
| 右下の操作パネル | `public/js/ui/page-tools.js` |
| 操作パネルの配置・スマホ表示 | `public/css/page-tools.css` |
| エリアタブ・URLハッシュ・キーボード操作 | `public/js/areas/area-tabs.js` |
| スケート・イベント写真の切り替え・サムネイル | `public/js/ui/galleries.js` |
| 店舗写真の共通ポップアップ・スワイプ・元の位置への復帰 | `public/js/ui/store-photos.js`・`public/css/store-photos.css` |
| 背景色・昼夕夜の切り替え・Safariの背景追従 | `public/js/effects/sky.js` |
| 雪・流れ星・サンタと軌跡 | `public/js/effects/sky-effects.js`・`public/js/effects/santa-flight.js`（サンタのそりと金の粉。試作ページと共用） |
| キーボード操作時のフォーカス表示 | `public/js/ui/accessibility.js` |
| リンク評価の星・点数・読み上げ表記 | `public/js/ui/ratings.js` |
| 本文の読み込みと失敗時の表示 | `public/js/areas/area-content.js` |
| 読み込みと各機能の初期化順序・連携 | `public/js/app.js` |
| 構造・参照・画像ファイルの一括チェック | `scripts/check_site.py` |

エリアのHTMLは本文だけのファイル。`head`・`body`・外側のタブパネルは書かず、画像やリンクの相対パスは `public/index.html` を基準にする（例：`media/写真.webp`）。既存のIDはタブ内リンクやスクリプトから参照するため維持する。

エリアを追加するときは `public/content/` に本文を作り、`index.html` の対応する `.area-panel` に `data-content="content/ファイル名.html"` と `aria-busy="true"` を付ける。タブ・操作パネルは本文取得前に使えるようにし、本文は並列で取得して各エリアの完了時に写真・地図・評価を初期化する。遅いエリアや取得失敗が他エリアの初期化を止めない。再試行は失敗したエリアだけを読み直す。

JavaScriptは `public/js/app.js` を唯一の `type="module"` エントリーとして読み込む。各機能はimport/exportで依存を明示し、`public/js/app.js` で接続先を組み合わせる。エリア変更は `public/js/areas/area-state.js` の通知で連携し、タブや写真レイアウトの変更時に背景の再計算を依頼する。各機能の状態やタイマーは、その機能のファイル内で管理する。

ページを再読み込みしたときは、URLのハッシュから選択中のエリアだけを復元し、ページの先頭から表示する。ブラウザーのスクロール位置の復元と、見出しのハッシュ（例：`#tatsumi-odaiba-cafe-title`）への移動は行わず、URLはエリアのID（例：`#tatsumi-odaiba`）に戻す。リンク・タイムライン・ハッシュの変更による見出しへの移動、リンク先のサイトから戻ったときの位置の復元は従来どおり（`public/js/areas/area-tabs.js`）。

## エリア本文の共通構造

六本木・二子玉川・神宮外苑・丸の内は、昼・夕方・夜を `.scene.scene-day`・`.scene.scene-sunset`・`.scene.scene-night` に分け、その内側を `.scene-inner` で囲む。新しいエリアもこの順序で作る。スケートの評価・写真操作は既存の `.skate-gallery`、ディナーは `.restaurants` と `.restaurant` を使う。

**エリア追加・更新時は、この構造に揃えることを必須とする。** 基本形は `public/content/futakotamagawa.html` を参照し、カフェ・ディナーカードは六本木とも照合する。同じ機能には同じタグ・クラス・入れ子・要素順を使い、エリアごとの独自構造を作らない。作業者向けの指示はルートの `AGENTS.md` にも記載している。

| 区分 | 必須の構造・順序 | 内容がある場合だけ追加するもの |
| --- | --- | --- |
| 全体 | `div.scene.scene-day` → `div.scene.scene-sunset` → `div.scene.scene-night`。各直下に `div.scene-inner` を1つ | 検討中のエリアは本文のみでよい |
| 昼 | `article.stop.day-stop` 内の `section.photo.meeting` と `nav.actions` → `section.walk-map` → 次の `article.stop.day-stop` 内の `section.skate-gallery` | スケートの後に、移動の時刻案内を `article.stop.day-stop` 内の `header.stop-header`・`p.stop-note`・`nav.actions` で追加可 |
| スケート | `section.skate-rating` → `details.skate-layout` → `div.gallery-stage` → `div.gallery-thumbnails` → `nav.actions` | 写真と操作リンクの間の `p.stop-note` |
| 夕方 | `section.cafe-section` → `article.stop.night-stop[data-stage="lights"]`。イルミ欄内にイベント単位の `section.light-gallery` | 複数イベントは同じギャラリーを追加。食後の候補にはその旨を明記 |
| カフェ | `header.stop-header`（時刻・h2）→ 店ごとの `article.cafe-card`（下記の共通構造） | 補足の `aside.cafe-card` |
| 夜 | `section.stop.night-stop.dinner-stop` → `footer[data-publication] > ul.credits-sources` | ディナーと出典の間の `details.extra`。食後のイベント写真もこの中に置く |
| ディナー | `header.dinner-header` → `div.restaurants > article.restaurant` | 六本木のように `section.restaurant-group` で店舗群を分け、h3と移動リンクを追加可 |
| レストラン | `a.restaurant-photo` → `div.restaurant-copy`。本文は `div.restaurant-meta` → h4店名 → `p.recommendation` → `div.course-meta` → `nav.actions` | 店名の後の `p.award`、コースの後の `p.course-caution`、本命表示（おすすめの後の `div.drink-meter` は必須） |

HTMLのインデントは2スペース。カフェ写真は `figure`・`a`・`img`、評価行は `div.skate-rating-row`・`dt`・`dd` をそれぞれ改行する。カフェの営業時間等の `div > dt + dd`、スケート写真の `figure > img`、ディナーカード内の短いメタ情報・操作リンクは、既存2エリアと同じ1行表記でよい。構造整理では本文・評価点・画像・リンク・既存IDを変更しない。

お店やイベントの本文には金額・予算・割引率を載せない。料理やお酒の特徴、開催日・営業時間・予約条件を中心に紹介する。

共通構造を変更する場合は、全エリア・このREADME・`scripts/check_site.py` を同時に見直す。チェックを通すために店舗別クラスや空の要素を足さず、情報の有無による任意要素だけを許容する。

### 本文を先に追加する段階

地図・写真を後で追加する場合は、`index.html` の対象 `.area-panel` に `data-content-phase="text"` を付ける。現在の5エリアは通常の写真構造を掲載済み。昼・夕方・夜、集合、評価、カフェ、イルミ、ディナー、出典のタグ・クラス・順序は共通構造を使い、一日の流れとディナー比較も通常どおり生成する。既存の完成済みエリアは変更しない。

この段階に限り、独立した `section.walk-map`、集合写真のimg、スケートの写真操作一式、カフェの `div.cafe-gallery`、ディナーの `a.restaurant-photo`、イベントの写真操作一式と写真出典を省略できる。空の地図・写真枠・操作ボタンや仮画像は置かない。スケートは評価の後に `header.stop-header`（time・h2）、`p.stop-note`、`nav.actions` を置き、イベントは `header.light-gallery-header`、`p.stop-note`、`nav.actions` の順にする。写真のない店舗でも本文・4つの店舗リンク・ディナーのお酒メーターは維持する。比較欄は写真がない店のサムネイル枠を表示しない。

写真を追加した箇所は通常の共通構造で検証する。店舗の追加写真JSONへの登録は、本文に写真を載せるときから必須とする。地図と全写真を揃えたら `data-content-phase` を外して通常の検証を通す。時刻・利用枠・予約条件が未確定なら、その旨を本文に明記し、評価の根拠を確認できない項目の点数を推測で埋めない。

### 一日の流れとディナー候補の比較

`public/js/ui/plan-overview.js` が本文取得後、予定のある全エリアに共通の案内を生成する。本文・既存ID・カードの並び順は維持し、HTMLファイルは書き換えない。検討中のエリアには生成しない。

- 昼の `.scene-inner` の先頭に `section.plan-overview` を置く。初期データは本文の時刻付きh2から作り、集合・スケート・任意の移動・カフェ・イルミ・ディナー候補を並べる。食後の任意の寄り道は含めない。リンク先は既存見出しのID、時刻はその見出しと同じ親要素のtimeのdatetimeから読む。移動の予定名には見出しの文字を使うため、移動の見出しは12文字以内にする。移動のアイコンは見出しの文字から決め、電車・地下鉄・線などを含めば電車、タクシー・車を含めば車、それ以外は徒歩にする。見出しや説明文は画面に出さず、時刻・アイコン・短い名前を線でつないだ1行のタイムラインにする。各予定の色は見出しが属する昼・夕方・夜の `.scene` から決め（`data-phase`）、ディナーのアイコンには候補の店数を重ねる。「一日の流れ」「候補」「店」は読み上げ用に残す。
- 表示する予定は共有された一日の流れ（上記の `/api/schedule`）で、時刻順に並べる。サーバーにつながっているときだけ、カード右下の縁に丸い鉛筆ボタン（読み上げ名「予定を編集」）を出す。押すとカード内に編集欄が開き、見出し「予定を編集」と「完了」ボタン、予定ごとに時刻・アイコンのチップ・名前（12文字以内）・削除ボタン、最後に追加欄を並べる。アイコンは集合・徒歩・電車・車（タクシー）・スケート・カフェ・イルミ・ディナー・時計・その他から選び、チップに選んだ絵を表示する（透明なselectを重ねて端末標準の選択肢を開く）。保存ボタンは置かず、変更から0.6秒後とEnterキーで自動保存し、「完了」で閉じるときに書きかけの変更も送る。名前が空など未完成の行は保存せず、閉じると元に戻る。入力欄は1remにしてスマホでの拡大を防ぐ。編集欄の列は `minmax(0, 1fr)`、名前欄は `width: 0` で残りの幅に収め、行がカードより広がってページが横に伸びないようにする。時刻欄は時計ボタンを隠して幅を詰め、欄を押すと時刻の選択を開く。予定は1エリア10件まで。7件以上は横にスクロールする。
- 本文の見出しから作った予定は、その見出しへのリンクを保つ。時刻を変えると、本文の見出し横の時刻も同じ時刻で表示する（HTMLは元の時刻のまま）。予定を削除しても本文の欄は残り、本文の時刻は元に戻る。画面から追加した予定はリンクにならず、直前の予定の色を使う。時刻は一日の流れだけに表示し、散歩マップ（`walk-maps.js`）には書かない。
- `.dinner-header` の直後に、初期状態が閉じた `details.dinner-comparison` を置く。summaryは全店の写真を重ねて「n店を比較」とだけ表示する。中は全グループの `article.restaurant` を本文順に並べた `ul.comparison-list` で、1店ごとに写真・店名・料理と場所（`.restaurant-meta` の先頭span）・食べログの点数（`.score` がある店のみ）、お酒のグラス（`.drink-meter` の `data-drink-score`）、時計アイコンと時間（`.duration`）、コースの帯（`.xmas-status`）を表示する。店名と写真から元の店舗カードへ移動し、本命の店は金色の枠と `.pick-label` の文言で示す。
- 時間がない店はダッシュを表示し、読み上げでは「本文に記載なし」と伝える。`.course-caution` がある店だけ、コースの帯をsummaryにした `details.comparison-course` で注意書きを開閉する。予算や未確認の条件を推測で追加しない。新規IDはエリア名を先頭に付け、再初期化で一覧を重複生成しない。

スタイルは `public/css/plan-overview.css`、接続は `public/js/app.js`。構造チェックでは、各予定の見出しID・時刻・移動の見出しの文字数、エリアIDが `CHECKLIST_AREAS` にあること、比較に使う各店舗の必須情報を検証する。新しいエリアを足すときは `public/js/shared/checklist-rules.js` の `CHECKLIST_AREAS` にIDを追加する（一日の流れの編集対象もこの一覧から決まる）。

### イルミネーションのイベント写真

**全エリアで、1イベントにつき異なる写真を5〜6枚掲載する。** 初期状態は横スワイプ、開くと縦一覧になる。画像の重複や切り抜きによる枚数合わせはしない。施設全体のクリスマスイベントは会場単位でまとめ、各写真のキャプションにショー・ツリー・並木等の場所や見どころを記載する。複数イベントを混ぜて1本のスライドにせず、独立した `section.light-gallery` を追加する。

`section.light-gallery` の中は次の順序に固定する。通常のイルミ欄でも、食後の `details.extra` 内でも同じ構造を使う。

1. `header.light-gallery-header`：`p.light-location`、任意のtime、h3のイベント名。sectionの `aria-labelledby` からそのh3を参照する。
2. `details.gallery-layout`：初期は閉じる。summaryの `aria-controls` から写真欄を参照し、「閉じて横スワイプ」「写真を縦に見る」の表示を切り替える。
3. `div.gallery-stage > div.gallery-track`：写真欄にエリア・イベント固有のIDと `tabindex="0"` を付ける。各写真は `figure.gallery-slide > img + figcaption`。キャプションに写真番号と内容を記載する。
4. `div.gallery-thumbnails`：各buttonの `aria-controls` を写真欄に合わせ、同じ画像のサムネイルを置く。先頭のみ `aria-current="true"`、初期はhidden。
5. `p.gallery-source`：公式写真の出典リンク、掲載年・撮影年、過去写真やイメージの区別。
6. `p.stop-note`：開催期間・点灯時間・当日楽しむ内容。12/23には終了している特別演出の写真や紹介は載せない。
7. `nav.actions`：公式案内・マップ等のリンク。

写真はWebP等に軽量化し、`loading="lazy"`・width・height・内容に合うaltを付ける。写真全体と著作権表示を見せるため、イベント写真は `object-fit: contain` とする。検討中のエリアや開催未確認のイベントに、写真や日程を捏造して追加しない。

スケートは既存の `.skate-gallery`・`.skate-layout`・`.skate-track`・`.skate-slide`、イベントは `.light-gallery`・`.gallery-layout`・`.gallery-track`・`.gallery-slide` を使用する。折りたたみ・横スクロールのスタイルと `public/js/ui/galleries.js` の操作処理は共用し、エリア別・イベント別のJavaScriptを増やさない。`data-stage="lights"` は主たるイルミ欄の外側articleに1つだけ付け、イベントごとに重複させない。

夕方に行くイベントはイルミ欄、食後に行くイベントは「もう少し歩く？」の `details.extra` に掲載する。同じギャラリーを両方に重複掲載しない。六本木ヒルズのマーケット・けやき坂等の6枚は食後の欄に集約している。

### 散歩コースと店舗リンク

辰巳・台場は辰巳駅2番出口前に集合し、スケート後に辰巳駅から東京テレポート駅へタクシーで移動する。生成する図は台場到着後の徒歩範囲に絞り、カフェ4店・ディナー6店のカードから店の印を読み取る。同じ建物の店舗は同じ地図の印にまとめ、CARESSは単独の座標で示す。集合写真、スケート写真3枚、店舗写真と共通写真ビューアー、イルミ写真・公式イメージ5枚を掲載済み。写真の共通構造が揃ったため、`data-content-phase` は外している。

散歩コースは全エリアで独立した `section.walk-map` とし、集合案内の後、リンク評価を含むスケート欄の直前に1つ置く。中は `details.walk-map-disclosure` で囲み、`open` を付けず初期状態では閉じる。`summary > h2` → `div.route-overview > figure`（空）→ 会場間の徒歩ルート → `details.route-destinations`（カフェ・ディナー別の店舗への徒歩ルート）の順にする。実線を基本の移動、点線を寄り道や別候補に使う。

地図は画像ファイルを作らず、エリアごとに `public/js/walk-map/walk-maps.js` へ設定を書く。`public/js/walk-map/walk-map.js` が本文の読み込み後に地図を描き、空の `figure` に入れる。地図に案内カード・番号・凡例が入るため、番号付きの予定リストやfigcaptionは置かない。設定のキーは `section.walk-map` のIDから `-route` を除いた名前（例：`roppongi-route` → `roppongi`）。座標はすべて `[緯度, 経度]`。

| 設定 | 内容 |
| --- | --- |
| `bounds` | 必ず表示する範囲 `[[南, 西], [北, 東]]`。地図はこの範囲を `size` の枠に収める |
| `places` | 建物などの名前付き地点。同じ建物の店はここを共有し、ルートからも名前で参照できる |
| `areas` | 会場の敷地（`venue`）・公園（`park`）の外形。公園は `label` を付けると名前を表示 |
| `roads` | 道路の折れ線と名前。`lights` でイルミの電飾、`expressway` で首都高の破線。`kind: 'rail'` で鉄道、`kind: 'river'` で川（`width` で太さ） |
| `landmarks` | 駅・高い建物・東京タワー。範囲外の目印は方角の端に「〜方面」として表示 |
| `spots` | スケート・イルミ・ツリー・マーケット等の、お店以外の立ち寄り先 |
| `stops`・`routes`・`walkTime` | 番号の丸、実線・点線のルート、所要時間のラベル |
| `cards`・`legend` | 案内カード（番号・場所名・アイコンと短い説明）と凡例。予定の時刻は一日の流れで編集・共有するため、カードには `time` を書かない（設計チェックで検証）。地図の空いている所に `x`・`y`（地図の単位、幅は `size`）で置く |

**お店は地図の設定に書かず、カフェ・ディナーのカードに属性を付ける。** カードを足せば地図にも出る。

| 属性 | 内容 |
| --- | --- |
| `data-map-kind` | `cafe` または `dinner`（必須） |
| `data-map-place` | `public/js/walk-map/walk-maps.js` の `places` のキー。同じ建物の店は同じキーにし、3店以上は「カフェ4店」のように1つの印にまとめる |
| `data-map-lat`・`data-map-lng` | 単独の店の座標。Googleマップで店を右クリックすると先頭に出る数値（緯度, 経度）を写す |
| `data-map-label` | 地図に出す短い名前（省略時は店名の見出し） |

ラベルは印・カード・他のラベルと重ならない向きに自動で置く。道路や敷地の形はOpenStreetMapのデータを簡略化したもので、エリアの `ul.credits-sources` に `© OpenStreetMap contributors`（ODbL）の出典リンクを必ず残す。新しいエリアの道路・敷地は、OpenStreetMap（Overpass API・Nominatim）で取得した座標を10m程度に間引いて書く。

各店舗の移動リンクは地図の項目に集約し、店舗カードへ混在させない。カフェとディナーの実店舗カードは `nav.actions.store-actions` に次の4項目を同じ順序で置く。

| 項目 | `data-store-action` | リンク先 |
| --- | --- | --- |
| 店舗情報 | `info` | 公式店舗案内または該当店舗の食べログ |
| メニュー・コース | `menu` | 掲載メニュー・コース詳細 |
| 利用・予約 | `booking` | 公式予約ページ・電話・利用案内。予約不可が確認済みなら `span.action-unavailable` で「予約不可」と表示 |
| 写真 | `photos` | 該当店舗の写真一覧 |

存在しない予約URLを作らない。補足だけのカード（ディナーのデザート説明・「温かい飲み物」等）は4項目の対象外。予定リンクで閉じた寄り道内のイベントへ移動した場合、`public/js/areas/area-tabs.js` がそのdetailsを開いてから移動先を表示する。操作パネルの「散歩コース」からも各エリアの地図に移動できる。

### 店舗写真のポップアップ

全エリアの `.cafe-card` と `.restaurant` は同じ写真ビューアーを使う。カードのHTML構造・元のhrefは維持し、`public/js/ui/store-photos.js` が本文取得後に「写真」リンク・`.cafe-photos a`・`a.restaurant-photo` を接続する。画像がある場合だけ `aria-haspopup="dialog"` を付け、通常クリックで `index.html` の単一の `dialog.store-photo-viewer` を開く。写真のない補足カード、dialog非対応の環境、Ctrl／Command等を併用したクリックは元のリンク動作を保つ。

ポップアップではカードに掲載済みの写真に、`public/content/store-photos.json` の店舗ID別の追加写真を連結する。各実店舗につき料理・内観を各5枚以上用意し、別店舗・同一画像・切り抜き・ほぼ同じ構図で枚数を埋めない。画像は `public/media/stores/店舗ID/` のWebP。店舗ID・カテゴリ・取得元・投稿者・サイズはJSONに保持する。料理／内観の分類は掲載元のカテゴリだけに頼らず画像を確認する。

追加写真のメタデータは共通のローダーで1回だけ取得する。初期エリア・エリアタブの切り替え後600ms待ち、選択エリアの各店の料理・内観の先頭各1枚（最大24枚）を低優先度・同時2件で先読みする。`public/js/ui/store-photo-preloader.js` が先読みのキュー・重複回避・最大32枚の参照保持を担当し、エリアの変更はarea-stateの通知で受ける。素早いタブ切り替えでは待機・未着手のキューを破棄する。非表示のタブ・オフライン・節約モード・3G以下では先読みを止め、表示する写真だけを取得する。

ポップアップでは前後1枚と次の次の1枚を優先して先読みする。先読みしたimg要素を表示時にそのまま再利用し、開発サーバーのno-store設定でも同じ写真を取り直さない。表示中の画像は次の画像が準備できるまで残し、キャッシュ済みなら読み込み表示の点滅を避ける。本文の写真は書き換えない。複数枚なら前後ボタン・左右キー・横スワイプで切り替え、1枚なら前後ボタンを隠す。写真ごとのコメント・出典欄はポップアップには置かず、元のカードの出典とエリアの `ul.credits-sources` に集約する。画像のaltは読み上げ用に維持する。「写真をもっと見る」は別タブで開く。

スマホではポップアップを画面全体に広げ、セーフエリアを含めて店名・閉じる・前後操作を確保し、残りを写真欄に割り当てる。横向きの低い画面では下部操作を1行にまとめる。店舗カードの4つのリンクは2列で揃え、エリアタブは全候補を表示したまま選択状態を明確にする。

収集元の店舗対応・目視選択インデックスは `scripts/store_photo_sources.json`、取得・重複確認・WebP変換は `scripts/collect_store_photos.py` に置く。更新時は `py -3 scripts/collect_store_photos.py`（Pillowが必要）。訪問者のブラウザーから食べログ等へ画像一覧を取得しない。既存に撮影年の情報がなければ推測で補完しない。

閉じるボタン・Escape・背景のクリックで閉じ、元のスクロール位置と起動したリンクへフォーカスを戻す。表示中は背景のスクロールを固定し、フォーカスの閉じ込めはnative dialogに任せる。画像読み込み失敗時は案内と外部リンクを残し、前後の写真へ移動できるようにする。専用CSSはビューアーの中だけへ適用する。

### ディナーのお酒メーター

ディナー候補の `article.restaurant` には、お酒の楽しみやすさを5段階で示すお酒メーターを必ず1つ付ける（構造チェックで必須）。`p.recommendation` と `div.course-meta` の間に次の1行を置き、`data-drink-score` と注記だけを書く。グラスの絵は `public/js/ui/ratings.js` が点数から描くので、`.drink-meter-glasses` は空にする。

```html
<div class="drink-meter" data-drink-score="5"><span class="drink-meter-label">お酒</span><span class="drink-meter-glasses"></span><span class="drink-meter-note">根拠を短く（銘柄の種類・ペアリング等）</span></div>
```

点数は、公式案内・予約サイト・取材記事で確認できたお酒の品ぞろえと提案から付ける。確認できない店に推測で点数を付けない。

| 点数 | 目安 |
| --- | --- |
| 5 | お酒が店の主役級。専門的な品ぞろえ（例：シャンパーニュ・ワイン100種以上、日本酒の専門リスト）と、料理に合わせるペアリングコースがある |
| 4 | 充実したリストに加え、ソムリエ等の提案やペアリングが選べる |
| 3 | グラスで数種類から選べ、料理に合わせた定番がそろう |
| 2 | 定番の数種類のみ。お酒は脇役 |
| 1 | ほとんど期待できない、または提供なし |

注記には点数の根拠（銘柄の種類・本数・ペアリングの有無など）を短く1〜2文で書く。

### 写真・掲載情報の共通説明と更新日

**各エリアのfooterにベタ書きするのは出典のリストだけとする。** `footer[data-publication] > ul.credits-sources` にエリア固有の出典・ライセンス・撮影年を残し、共通の見出し・説明・更新日を複製しない。`public/js/ui/publication.js` が本文読み込み後に共通の `details.credits` を作り、各エリアの出典リストを収める。

更新日の唯一の編集箇所は `index.html` の「最新情報」にある `time[data-site-updated]` の `datetime`（`YYYY-MM-DD`）。上部の「MM/DD 更新」と全エリアの「最終更新：YYYY年M月D日」を同じ値から生成する。実行した当日の日付を自動採用せず、内容を更新した日にこの属性を直す。これは掲載内容の最終更新日であり、写真の撮影日や全情報の再確認日ではない。写真固有の撮影年・過去写真の注記は更新日に合わせて変更しない。

背景の変化を判定する位置は、各エリアに次の目印を1つずつ付ける。表示用のIDやクラスを変更しても、目印は維持する。検討中のエリアには付けない。

| 位置 | 属性 |
| --- | --- |
| スケートの `.skate-gallery` | `data-stage="skate"` |
| カフェの `.stop-header` | `data-stage="cafe"` |
| イルミネーションの `.stop` | `data-stage="lights"` |

カフェ欄は `.cafe-section` の先頭に `.stop-header`（時刻・h2見出し）を置き、各店を次の順序で記載する。HARBSも他店も同じ構造を使う。

1. `article.cafe-card`：`aria-labelledby` で店名のh3と関連付ける。
2. `header.cafe-card-header`：`.cafe-location`（種類・フロア）、h3（店名）。
3. `div.cafe-gallery`：`.cafe-photos` 内に写真ごとのfigureを置く。その下の `.cafe-photo-source` に出典を書く。通常の店舗カードでは必須。写真のない補足カード（aside・寄り道内）では全体を省略できる。
4. `div.cafe-card-body`：`.cafe-recommendation`（短いおすすめ）、`dl.cafe-facts`（営業時間・予約条件）、`nav.actions`（公式案内・予約）。写真のない補足カードでは基本情報も省略できる。

写真は枚数にかかわらず `.cafe-photos` を使い、各figureの内側を `a > img` とする。列数は画面幅と枚数から自動調整され、店舗別・枚数別の専用クラスは不要。写真の下には必ず `.cafe-photo-source`、本文には `.cafe-recommendation` と `dl.cafe-facts` を置く。新規IDは `marunouchi-cafe-title` のように「エリア名-役割」とし、別エリアと重複させない。カフェ見出しも `roppongi-cafe-title`・`futakotamagawa-cafe-title` の命名に揃えている。ディナーのデザート補足は `aside.cafe-card` として同じ内側の構造を使う。

リンク評価は、各 `.skate-rating-row` の `data-score="4"` のように1〜5の点数を指定する。判断材料がない項目は省略せず、`data-score="unrated"` とし、灰色の「—」と読み上げ用の「未評価」を表示する。既存の点数は変えない。`data-rating` と説明側の `data-rating-note` を同じキーにする。星の欄の `dd` と説明見出しの `dt` は空にし、`public/js/ui/ratings.js` が同じ値から生成する。説明本文で点数を出す場合は `<span data-rating-score></span>` を使う。スケート写真の列数は `public/js/ui/galleries.js` がサムネイル数から設定するため、`--gallery-count` の手入力は不要。

夜の演出はページ表示ごとに抽選する。雪は1/3、その雪が選ばれた場合にサンタのそりをさらに1/10で抽選（全体では1/30）。流れ星は夜空が画面全体を覆ってから10秒おきに流れる。そりは雪が降る夜の背景で15秒後に7秒かけて横切り、一度だけ表示する。昼の背景や非表示タブへ移ると待機・表示を中止し、夜へ戻ってから待ち直す（そりは未表示の場合のみ）。

昼→夕方→夜の空は、下へスクロールすると次の空が画面の下からせり上がり、上へ戻ると上から元の空に戻る（`public/css/style.css` の `.sky-sunset`・`.sky-night` のマスク）。`--sunset-opacity`・`--night-opacity` はその進み具合（0〜1）で、`public/js/effects/sky.js` がスクロール位置から計算する。動きを減らす設定では演出を表示しない。そりのシルエットは `public/media/santa-sleigh.svg`。飛行中はそりの後ろから金粉をまき、粒はその場に残って1.6〜3.4秒で消える。

最新情報は `index.html` の `.updates-list` に新しい順で追加する。各項目は日付の `time`（`datetime="YYYY-MM-DD"`、表示は `MM/DD`）→ エリア名の `.updates-area` → 本文の `p` の順で構成する（例：`<li><time datetime="2026-11-30">11/30</time><span class="updates-area">全エリア</span><p>…</p></li>`）。日付はその内容を掲載した日で、`data-site-updated` より後の日付にはしない。初期状態は閉じ、開くと最新3件を表示して4件目以降を欄内でスクロールする。件数と表示範囲は `public/js/ui/updates.js` が自動計算するため、件数ごとの高さ指定は不要。内容を更新したら `time[data-site-updated]` の `datetime` を変更する。

操作部品の色・余白・状態表示は `public/css/controls.css` にまとめる。ボタン相当の操作領域は高さ・幅ともに最小44px相当、操作テキストは14px相当以上。夜背景と明るいカードで配色を切り替え、選択中・ホバー・押下中・キーボードフォーカスを区別する。文章中の出典リンクは下線付きのテキストリンクとして扱う。

右下の操作パネルは初期状態で閉じ、本文の読み込み後に表示する。開くと `tabindex="-1"` のパネル見出しへフォーカスを移し、エリア選択欄には自動でフォーカスしない。Tabキーで閉じるボタン・エリア選択欄へ進める。エリアの選択肢は既存のタブから生成し、`public/js/areas/area-tabs.js` が返す選択関数で切り替える。予定への移動先は表示中のエリアの `data-stage` と `.dinner-stop` から取得するため、未作成の項目は操作不可になる。Escape・閉じる操作では起動ボタンへ、予定への移動では移動先へフォーカスを戻す。外側のクリックやパネル外へのフォーカス移動でも閉じる。

演出のオン・オフ操作と保存設定は設けず、端末の「動きを減らす」設定に従う。URLコピーが使えない場合は、選択済みのURL入力欄を表示する。

## 手元で見る

リポジトリの直下で次を実行し、ブラウザーで `http://127.0.0.1:8000/` を開く。

```sh
py -3 scripts/preview.py
```

macOS/Linuxでは `py -3` を `python3` に読み替える。本文をHTTPで読み込むため、HTMLファイルの直接オープンではなく、このURLから見る。JavaScriptを有効にしておく。

プレビュー用サーバーはJavaScriptを `text/javascript` として配信する。Windowsの拡張子設定に左右される `python -m http.server` では、`.js` が `text/plain` となりES modulesが実行されない場合があるため、上記のスクリプトを使う。開発中のキャッシュと条件付き取得も無効にし、配信形式を含めて最新のファイルを返す。別ポートは `--port 8001` のように指定する。

試作ページ `http://127.0.0.1:8000/lab/day-builder.html` は、ツリーの星にエリア、ツリーにカフェ・ディナーのオーナメントをかけ（スケートとイルミはエリアから自動）、「確定」で2人それぞれの一日を、上から下へ流れる時間軸に左右2列で並べて見せる（縦にスクロール）。星に飾ったエリアは、星からドラッグして外すと星が空欄に戻り、カフェ・ディナーを含むすべてのオーナメントも外れる（スケート・イルミは星のエリアに付いてくる）。「確定」を押すと、左から吹雪が吹き込んで画面を真っ白に覆い、その間に軸の画面へ切り替わり、吹雪が右へ抜けるにつれて軸の画面が左から現れ、画面の右端は壁の扱いで、吹雪の壁が抜けた後は、壁に当たった風が下から壁沿いに上がって左へ巻き返す。その流れに乗った雪が時々（同時に数個まで）、壁の手前から曲線を描いて壁沿いに巻き上がり、左へ巻き返しながら消える（ほかの雪はそのまま右へ抜ける）。風がやんだ後も弱い風が右へ吹き、残った雪が揺れながら7秒ほど漂う（漂う間も画面は操作できる。`day-blizzard.js`。確定内容の保存が終わるまで白い間で待つ。OSやブラウザーで動きを減らす設定のときは吹雪なしで切り替える）。ページを開いたとき、その端末がふたりのどちらか分からなければ、ツリーの前に（本文や予定の読み込みを待たずにすぐ）全画面の「自分の靴下を選んでね」（壁の上の釘に掛けたオーク枠の黒板に、チョークで書き、その下に靴下を指す下向きの矢印をチョークで描く。手書きフォントは読み込まず、`day-builder.html` の `#who-chalk` フィルターで輪郭をざらつかせ粉の抜けを付ける）を出し、人が暮らしている北欧のリビング（壁は明るい生成りのまま、置いてある物はくすんだ色。オークの床、水平なオークの棚に紅茶の缶・ティーポット・ティーバッグのひもが垂れたカップ・ユーカリの一輪挿し、棚の下の紙の星、曲がって掛かった冬の絵と差し込んだポストカード、リネンのカーテンの付いた雪の夜の窓とアドベントスター、まっすぐ下がったリース（厚い緑の輪にピンク・クリーム・水色・黄色・赤のフェルトボール、フェルトのハート2つと麦わらの星、赤白ギンガムの丸いリボン）、少しすすけて白い塗装がところどころはげたレンガの暖炉、オークの棚には鮮やかな緑に赤い実のガーランド（電飾なし）・高さの違うキャンドル・倒れかけたクリスマスカード・木のツリー・帽子の先が垂れたトムテ、炉の中の白樺の薪、炉床のマグカップ、ブランケットを掛けた大きな薪かごとその後ろに立つ実物大の火かき道具、転がり出た薪、ずれてめくれたラグに転がったくるみ割り人形・脱いだスリッパ・伏せた本、トタンのバケツのもみの木とプレゼント）で、棚に下がった名前入りのフェアアイル柄のニットの靴下2つ（リブ編みの履き口に名前（フォントで組まず、ひらがなを1画ずつ手描きの線で刺しゅうしたように描く。`day-builder.js` の `NAME_STITCHES`。名前を変えるときはその字の線を足す）、ドット・ジグザグ・八芒星の帯、かかととつま先は別の色。たくや：オレンジと黄色のパステル、あかり：水色とピンクのパステル。`day-builder.js` の `PEOPLE` の `stocking`。つま先はどちらも右向き）から自分のものをタップして選ぶ。部屋の絵は `day-room.js` の `fireplaceArt`、靴下は `day-builder.js` の `stockingSvg` が描く。どちらも、形を塗った上に少しずらした茶色の線を重ね（版ずれのような手描きの線）、フィルター（`#who-hand`）で輪郭をわずかに揺らす。部屋の形のばらつきは固定の乱数で毎回同じにする。壁と靴下はくすませず、紙の粒や汚れ・周りの暗がりも乗せない（薄汚れて見えるため）。炎と部屋の灯りは絵とは別の層にして `transform`・`opacity` だけでゆらめかせる（絵を描き直さないので間引かない）。部屋は窓を抜けるときの逆回しのように開く（窓の夜（アドベントスターとオーロラの光を窓と同じ位置に描いた層 `.who-night`）がページの夜の上に画面を覆い、窓ガラスの大きさまで縮んで窓の絵に溶け、その下で部屋はわずかに大きい状態から元の大きさに落ち着く。約1.2秒。`intoRoom`。部屋そのものは大きく拡大しない：iPhoneでは大きく拡大した部屋を描き直すのが間に合わず、部屋が欠けて見えるため。止まるまで靴下は押せない）。暖炉の灯りは靴下にも下の火の側から当たり、レンガの灯りと同じリズムで明滅する（靴下の形で切り抜いた別の層 `.who-firelight` に `soft-light` で重ね、靴下の色をくすませない）。靴下はゆっくり揺れ、指が触れた瞬間にフックの方へ少し縮み、離すと少し弾んで戻る（`scale` を使い、揺れ・跳ねとは別に動かす。長押しのメニュー・文字選択・ダブルタップの拡大は出さない）。タップした靴下は跳ねて光の粒を数個こぼし、そのまま窓を抜けて外へ出る（約2秒。`throughWindow`）。窓の外はページの背景のサンタ村と同じ夜（オーロラ、雪のトウヒ、灯りのともる小屋）で、ページと同じ六花の雪の結晶（`css/sky-weather.css` の `.sky-snow`）が窓枠と桟・カーテンの奥に降る（窓が小さいので数を減らす。`day-room.js` の `WINDOW_SNOW`）。誰か分かるまで（名前を選ぶか、覚えている名前を確かめるまで）、ツリー・上部・オーナメントは隠して夜だけを見せる（`body.is-identifying`）。部屋は窓が画面の中央に来るよう動きながら拡大し、窓の夜が画面を覆ったところでページの夜へ溶ける。アドベントスターだけは部屋とは別の層で小さくなって遠い星になり、質問が閉じた後もページの夜空にしばらく残ってから溶け込む。動きを減らす設定では炎・灯り・揺れ・粒・窓から入る動きを止め、部屋がふわっと消えるだけにする（ログインは共通パスワードで、サーバーには2人の区別がつかないため）。選んだ結果はその端末のブラウザー（localStorage）に残り、次からは聞かない（別のブラウザーやシークレットウィンドウでは、また名前だけ聞く）。その人のキャラクターがまだなければ、続けて「好きなキャラクターを選んでね」で6種類（トナカイ・ゆきだるま・エルフ・ジンジャーマン・シロクマ・ツリー）から1つ選ぶ。キャラクターはサーバーに名前と結び付けて保存するので、選ぶのは最初の1回だけ（キャラクターを選べるようになる前に保存した確定内容は、キャラクターなしとして扱い、選んでもらう。確定内容はそのまま残す）。質問を開いたときは見出しにフォーカスを置き、どちらかのボタンが選ばれているように見えないようにする。相手のキャラクターは薄く「（相手の名前）が選択中」と出て選べず、同時に同じものを選んだときはサーバーが後のほうを断り（409）、選び直してもらう。どちらの質問もEscなどで閉じない。開くたびに、上部の下に「こんにちは、たくやくん／あかりちゃん」（自分の一日を確定する前）か「おかえり、たくやくん／あかりちゃん」（確定した後）を4秒ほど出し、横の「ちがう？」で名前を選び直せる。軸の画面の列には名前とキャラクターを出す。軸の画面の「自分の軸をクリア」は、確認のうえ自分の確定内容だけを消す（キャラクターは残り、相手の軸はそのまま）。たくやの軸の画面にだけ「あかりをはじめからにする」が出て（`day-builder.js` の `PEOPLE` の `startsOver`。サーバーにつながっているときだけ）、確認のうえ、あかりのキャラクターと確定内容をサーバーから消し、あかりを初めて開いたときの状態に戻す。あかりの枠には消した回数（`reset`）だけを残し、以後の保存でも引き継ぐ。各端末は名前を選んだときの回数を覚えておき（localStorage）、開いたときにサーバーの回数が増えていれば名前を忘れて「自分の靴下を選んでね」から聞き直す。2人は共通パスワードなので、これは画面上の区別で、サーバーが誰の操作かを確かめるものではない。エリアの詳細には、エリア本文のイルミのギャラリーの写真を横に並べる（詳細やオーナメントのシートは、開くたびに上端・1枚目から表示する）。すべて飾ると、画面下に「確定」と「やり直す」が並ぶ（「やり直す」は上部の「…」メニューのものと同じく最初から選び直す）。上部は左に日付、右に「ふたりの軸」（確定内容があるとき）と「…」メニュー（やり直す・旧サイト・ログアウト）を置く。軸の画面の下は「ツリーに戻る」と「画像で保存」「まるごともらう」（出せるときだけ）を並べ、「相手の選択を更新」「自分の軸をクリア」「はじめからにする」は上向きに開く「…」メニューにまとめる。メニューは項目を選ぶと閉じ、外側のタップとEscでも閉じる。ページの文字は丸ゴシックにそろえる（Googleフォントの Zen Maru Gothic を `day-builder.html` で読み込み、`day-builder.css` の `--round` で指定。読み込めないときはMac・iPhoneのヒラギノ丸ゴシック、なければ端末のゴシック。「画像で保存」の絵も同じ書体で描く）。「ログアウト」は、`/logout` へ `fetch` でPOSTしてからログイン画面へ移る（このページはリファラーを送らない設定のため、フォームで送ると `Origin: null` になりサーバーに断られる）。背景はログイン画面と同じ雪・星・流れ星（`css/sky-weather.css` を共用）に、夜の街並みのシルエットを重ね、星に飾ったエリアの景色（六本木：森タワーと東京タワー、丸の内：東京駅丸の内駅舎（中央棟と南北のドーム）、辰巳・台場：レインボーブリッジ、二子玉川：多摩川と二子玉川ライズ、神宮外苑：いちょう並木と絵画館）に切り替える。エリアがないときは、オーロラの下のフィンランドのサンタ村（雪のトウヒの森、ログハウス、トナカイ、森へ続く雪の小道と雪だるま、ランタンの灯りが落ちた月明かりの雪原）。エリア本文から読むのはエリア・時刻・スケート・イルミだけで、本文・確認事項・一日の流れには書き込まない。カフェ・ディナーの候補は、エリア本文に載っている店（PCで食べログから読んだ `public/lab/day-stores.json`）と、食べログのURLを貼って作った店で、2人で共有する。星に飾ったエリアの店だけが並ぶ。プレビュー用サーバーに試作専用の2つの読み書き口がある。

スマホの電池を守るため、試作ページは開いたままでも画面を描き直し続けない。オーナメントの位置の計算（`requestAnimationFrame`）は、どれかが動いている間だけ回り、全部が止まると休む。SVGの中（街並み・サンタ村・ツリーのガーランド）や影・フィルターを動かすCSSアニメーションは、変わるたびに絵全体を描き直すので、`day-builder.js` の `PACED_ANIMATIONS` に名前を足し、毎秒 `PACED_FPS` コマに間引く（窓の明滅・煙など数秒かけてゆっくり変わるものは `SLOW_PACED` に入れ、その3分の1に間引く）。間引く対象の一覧はページの全アニメーションを調べて作るので、毎コマではなく1秒ごとに作り直し、見えていない要素（軸の画面の下のツリーなど）は止めたままにする。フェードアウトした景色は `visibility: hidden` で描かず、フェードが終わると `is-off` で中のアニメーションごと外す（6つの街並みには千を超える窓があり、止めていても毎コマの処理に乗るため。`day-skyline.js`）。ドラッグの案内線の点線は、線を引いている間だけ動かす。雪・星・流れ星・オーナメントの揺れのように `transform`・`opacity` だけを動かすものは間引かない。流れ星は10秒ごとに1回抽選し（`day-meteors.js`）、1/10で旧サイトと同じサンタのそり（金の粉を落としながら7秒で横切る。`js/effects/santa-flight.js`。旧サイトは右から左へ少し下がるが、試作ページでは右の上から3分の1ほどの高さから左上へ機首を上げて上っていき、絵は動く版の `media/santa-sleigh-flying.svg`（トナカイが脚を振って駆け、先頭の鼻が明滅し、そりが揺れ、サンタが手を振る。飛んでいる間だけ表示）で、袋からときどきプレゼントがこぼれて回りながら落ちる）、1/20で流星群（60個の流れ星が、長さ・速さ・時刻をばらばらにして約4秒、空一面に流れる）、それ以外は空の中央に1つ流す。流す間だけ動かし、その間は何も描き直さない（以前のCSSの繰り返しアニメーションは見えない間も動いていた）。ページが非表示のとき、動きを減らす設定のとき、部屋の画面の表示中は流さない。試しに見るときは、アドレスに `?sky=santa`（サンタ）か `?sky=shower`（流星群）を付けて開くと、開いて2秒後から毎回それが出る。サンタ村のオーロラは、細い光の筋を並べるとスマホで針が漂うように見えるので、ぼかした1枚の幕として描き、街並みとは別の層（`day-skyline.js` の `auroraLayer`）に置いて、その層ごと揺らし明滅させる（描き直さないので間引かない）。確定後の吹雪は1枚のcanvasに描き、吹いている間と雪が漂う数秒だけ動かして終わったら取り除く。演出を足すときは、この区別に合わせる。

- `/api/tabelog`（`scripts/tabelog_preview.py`）：貼り付けた食べログの店舗URLについて、その店のトップページだけを取得し、店名・代表写真・ジャンル・点数・位置・店舗PRコメントを返す。口コミと金額は返さない。
  - 食べログのURLを貼ってオーナメントを作る欄は、いまは非表示（`public/lab/day-builder.js` の `LINK_FIELD = false`）。欄を隠し、ページに貼ったURLも無視する。`true` にすると以下の動きに戻る。
  - 試作ページは、貼り付けた文字列のどこかにある店舗URLだけを取り出して送る（食べログの「コピー」で付く店名・電話番号・住所の行は送らない）。
  - 追加できるのは、いずれかのエリアの散歩マップにある駅（`public/js/walk-map/walk-maps.js` の `kind: 'station'`）から1km以内の店だけ。いちばん近い駅のエリアに入る。
  - 1つのエリアの1つの段（カフェ／ディナー）のオーナメントは10個まで。ヒントの文言とツリーの星の間に、全部が収まる大きさで行に並ぶ。オーナメントは、詳細の「このオーナメントを消す」か、ドラッグ中に入力欄の位置に出るごみ箱で消せる。消すと2人の画面から消える。
  - 読み取りに失敗したときの応答には理由 `reason` が付く（`tabelog-403` は食べログがサーバーからの取得を断った、`not-store-page` はページの形が違う、`network` は通信できない）。試作ページはエラー文に添えて表示する。
  - 本番では食べログがサーバーからの取得を断る（`tabelog-403`）。そのためエリア本文の店は、食べログを読めるPCで `py -3 scripts/build_day_stores.py` を実行して `public/lab/day-stores.json` を作り、サイトと一緒に配信する。店ごとの食べログは、カードの「店舗情報・利用／予約・写真・メニュー」のリンク（写真の出典は別店舗のことがあるので使わない）、なければ食べログの検索の1件目（エリアの散歩マップの範囲から約1km以内のときだけ）から決める。口コミと金額は保存しない。エリア本文の店を変えたら、このスクリプトを実行し直す。オーナメントの写真は、食べログの店の代表写真（外観・店内のことが多い）ではなく、`scripts/day_store_photos.json` に店IDごとに指定した写真を使う（エリア本文のカード写真か `public/content/store-photos.json` の料理写真から、おいしそうに見えるものを目で選んだもの。指定がない店だけ代表写真）。試作ページは本文の店の写真を常に `day-stores.json` から取るため、サーバーに送り済みの店も新しい写真で表示される。
  - 試作ページは開いたときに、まだサーバーへ送っていない本文の店を `seed-stores` で送る。サーバーは送られた店のIDを覚え、同じ店は二度と足さないので、消した本文の店は戻らない。
  - `/api/tabelog` で店の情報を読めないときは、貼り付けた店名・住所を使い、住所を国土地理院の住所検索（`msearch.gsi.go.jp`）で位置に直す。このとき写真・点数・ジャンルはなく、カフェ／ディナーは選んでいる途中の段に入る。
- `/api/day-plans`（`scripts/day_plans_preview.py`）：2人分の枠（キーは以前の固定キャラの名残で `reindeer`＝たくや・`snowman`＝あかり）ごとの選んだキャラクター（`avatar`。相手と同じもの・枠と違うものは409で断る。キャラクター導入前の保存は枠と同じキャラ扱い）と確定内容（エリアとカフェ・ディナーの店の写し）と、2人で共有する店（本文の店と食べログから作った店、エリアごと各段10個まで）と、送られた本文の店のIDを、サーバーの起動中だけメモリーに保存する。`op` 付きのPOST（`add-store`・`remove-store`・`move-store`・`seed-stores`）が店を変え、`reset-person` が1人をはじめからにし、それ以外が確定内容を変える。サーバーがないとき（静的配信）は、店はその端末だけに保存する。

本番（Cloudflare）では同じ2つを `functions/api/tabelog.js`・`functions/api/day-plans.js`（中身は `server/tabelog/`・`server/day-plans/`）が受け、予定・共有店舗は `DAY_PLANS_STORE`（Durable Object）に保存し、既存KVの `day-plans` は初回だけ取り込む。食べログの読み取り結果は既存の `CHECKS`（`tabelog:<店舗URL>`）に7日間保存する。予定の共有保存には下記のバインディング設定が必要。ルールを変えるときは、プレビュー用のPythonとサーバー用のJavaScriptを同時に直す。ログイン後やサイトのトップ（`/`）を開いたときは、この「12/23をつくる」が最初に開く（`index.html` の先頭のスクリプトが、アドレスに `#エリア` も `?list` もないときだけ切り替える）。リストは「12/23をつくる」の「リスト」（`/?list`）やエリアの詳細のリンク（`#エリア`）から開き、リストの操作パネルの「12/23をつくる」で戻れる。

### ツリー画面の共有保存と移行

`public/lab/day-plans-sync.js` が通信の順序・確定値のキャッシュ・未送信の予定を管理する。予定を端末に保存できた段階では「端末に保存済み・共有待ち」、サーバーの成功応答後に「共有済み」を表示する。通信失敗を共有成功として扱わない。未送信分はlocalStorageの `christmas2026-day-builder-sync-v1` に保持し、再読み込み後も復元する。定期取得・オンライン復帰時に再送する。端末保存にも失敗したら確定画面へ進まない。キャラクター競合やリセット後の古い保存は自動で上書きせず、利用者に確認を促す。ハート・予約マーク・キャラクター変更は接続中だけ保存できる。

本番の更新は `server/day-plans/day-plans-object.js` の `DayPlansStore` がトランザクションで確定する。予定・キャラクター・店舗・マークを同じObjectで扱う。保存先を接続するまでは、既存KVの読み取りだけを提供し、POSTは503を返す。端末の未送信予定は接続後に再送される。

移行は次の順序で行う。コードの変更だけでは本番設定へ反映されない。

1. 編集を止め、現在の `/api/day-plans` のJSONを退避する。
2. `wrangler.checklist.jsonc` の既存KVを確認し、`npx wrangler deploy --config wrangler.checklist.jsonc` で専用Workerを更新する（v2で `DayPlansStore` を追加。既存の `ChecklistStore` は維持）。
3. PagesのProduction／Previewで、Durable Objectバインディング `DAY_PLANS_STORE` を追加し、Worker `christmas-checklist-store` の `DayPlansStore` を選ぶ。`CHECKS` は残す。サイトを再デプロイする。Workers配信の場合は `wrangler.jsonc` に同じバインディングを記載済み。
4. 初回GETの予定・店舗・seededが退避内容と一致すること、2端末の同時保存、再読み込み、通信失敗からの再送を確認して編集を再開する。

初回取り込み後はObjectが正本。バインディングを外すと古いKVの読み取りに戻るため、戻す場合はObjectの最新値を退避してから別途移行する。認証付きローカルプレビューも、メモリー上のトランザクションで同じ保存アダプターを使用する。本番の移行・公開は自動実行しない。

`node scripts/check_day_plans.cjs` は未送信の再読み込み・復旧後再送・取得と保存の順序・競合・リセット保護・同時保存・初回移行と再起動・実際の確定画面の分岐を検証する。`npm test` にも含む。

## 変更後の確認

公開前に、リポジトリの直下で次を実行する。Python 3.9以上の標準機能だけで動き、ブラウザー・ネットワーク・追加パッケージは使わない。

```sh
py -3 scripts/check_site.py
```

全エリアを結合した状態で、HTMLの閉じ忘れ、ID重複、参照先・ローカル画像の欠落、昼夕夜の共通構造、カフェ・レストランの必須要素と並び順、イベント写真5〜6枚・重複・出典・キャプション、写真とサムネイルの対応、評価点と説明の対応を確認する。問題があればファイル名・行番号と理由を表示し、終了コード1を返す。

チェック自体の異常検出を確かめる場合は次を実行する。一時コピーに不整合を作って検証し、元の公開ファイルは変更しない。

```sh
py -3 -B -m unittest discover -s scripts -p "test_*.py"
```

Node.jsがある環境では、タブ・URLハッシュ・キーボード、写真操作、点数の再描画、昼夜の切り替え、演出の一度限りの表示・中断・再開も確認できる。実ブラウザーの描画確認は別途行う。

```sh
node scripts/check_interactions.cjs
node scripts/check_architecture.cjs
node scripts/check_auth.cjs
```

Node.js 20以降では `npm test` でもJavaScriptの4つのチェックを実行できる（パッケージのインストール不要）。未送信チェックの再読み込み後の復元・再送、通信と編集の順序、入力検証、保存アダプターの同時更新も確認する。Cloudflare実環境への接続・データ移行は行わない。

## 共通パスワードでログインする

認証のON/OFFは、Cloudflareの通常の環境変数（Text）`AUTH_ENABLED`で切り替える。

| `AUTH_ENABLED` | 動作 |
| --- | --- |
| `true` または未設定 | ON。ログインが必要 |
| `false` | OFF。ログインなしで本文・写真・APIを利用できる。パスワード等のSecretも不要 |
| その他の値 | ONとして扱う |

値は小文字の文字列`true`・`false`を使う。Cloudflareの対象プロジェクト → Settings → Variables and Secretsで追加・変更する。PagesではProductionとPreviewを個別に設定し、変更後に対象環境を再デプロイする。Workersは変更をDeployして反映する。OFFにするとURLを知る人が予定・確認事項も編集できる。ONへ戻す前に、下記2つのSecretを設定する。HTTPS・同一Originの書き込み検証・no-storeはOFFでも維持する。

以下は認証ONの場合の設定と動作。

メールアドレスは不要。共通パスワードをLINE等で共有し、最初にパスワードを入力する。画面は `public/login.html`・`public/css/login.css`、認証は `server/auth/`。ログインは7日間有効で、ページ操作の「ログアウト」から終了できる。ログイン画面ではパスワードを「あいことば」と呼び、欄は伏せ字にしない普通のテキスト欄（`name="aikotoba"`）にする。`type="password"`・`-webkit-text-security`（伏せ字）・欄やラベルの「password／パスワード」のどれかがあると、iPhoneがログインのたびに「パスワードを保存しますか」と聞くため（`check_auth.cjs` が確かめる）。自動修正・候補・大文字化は切り、キーボードに覚えさせない。そのぶんパスワードの自動入力は使えず、入力中の文字は画面に見える。写真・エリア本文・JavaScript・確認事項と予定のAPIにも認証を適用する。公開するのはログイン画面とそのCSSだけ。

Cloudflareの対象プロジェクトに、次の2つを暗号化されたSecretとして登録する。パスワードや署名キーをHTML・JavaScript・Gitへ書かない。

本番ではCloudflareから渡される`env.AUTH_ENABLED`・`env.SITE_PASSWORD`・`env.SESSION_SECRET`を参照する。Pagesは`context.env`、Workersは`fetch(request, env)`から認証処理へ渡す。`check_auth.cjs`の固定値はテスト専用、`preview-auth.cjs`の生成値はローカルプレビュー専用で、本番では使わない。

ログイン画面の雪は、ログイン後と同じ六方向の結晶48個・大きさ・降る間隔・速度・回転を使う。`public/css/sky-weather.css`を両画面で共用し、ログイン画面の流れ星は10秒おきに流す。雪と流れ星は操作を遮らず、端末の「動きを減らす」設定では止める。パスワードの下限は画面・サーバーの両方で4文字。

| Secret | 値 |
| --- | --- |
| `SITE_PASSWORD` | このサイト専用の4〜256文字のパスワード |
| `SESSION_SECRET` | セッション署名用の32文字以上のランダムな文字列。パスワードとは別の値 |

どちらかが未設定・条件外なら503で止め、本文を配信しない。どちらかを変更すると既存のログインも無効になる。CookieはHttpOnly・SameSite=Lax、本番HTTPSではSecureと`__Host-`接頭辞を付ける。保護された応答はブラウザーや共有キャッシュへ保存させない。現在の端末に既に保存済みの予定・確認事項のキャッシュを消す処理は行わない。

**現在の本番（Cloudflare Pages）**

1. Workers & Pages → 対象Pages → Settings → Variables and Secretsで、Productionに上の2つをSecretとして登録する。Previewにも公開するなら別途設定する。
2. Settings → Runtime → **Fail open / closedをFail closed**にする。Functionsの上限到達時に認証を飛ばして静的ファイルを配信させない。
3. `functions/_middleware.js` と `public/_routes.json` を含めてデプロイする。`include: ["/*"]`・`exclude: []` を維持する。Pagesはルートの`wrangler.jsonc`を使用しない。
4. 未ログインで本文・写真・`/api/checklist`・`/api/schedule`が取得できないことと、ログイン後の表示・編集・ログアウトを確認する。別の公開URLや旧デプロイも個別に閉じる。

**Workersで配信する場合**

同じ2つのSecretをWorkers側に登録する。`worker.js`が同じ認証を使う。`wrangler.jsonc` の `assets.run_worker_first: true` は静的ファイルの認証に必要なので維持する。`workers_dev` と `preview_urls` は既存どおりfalseのまま。公開先URLの有効化・デプロイは別途行う。

ログイン失敗は、同じ実行環境内でIPごとに5分間8回までに抑える。この制限はメモリー上の補助で、実行環境をまたぐ分散レート制限ではない。

**ログイン動作のローカルプレビュー（Node.js 20以上）**

```sh
node scripts/preview-auth.cjs
```

`http://127.0.0.1:8001/` とプレビュー専用パスワードが表示される。本番Secretや本番KVへ接続せず、パスワード・署名キー・編集した共有データは終了時に破棄する。別ポートは `node scripts/preview-auth.cjs 8002`。既存の `scripts/preview.py` は見た目だけの静的プレビューで、認証を実行しない。

`scripts/check_auth.cjs` は実際のWorker・PagesミドルウェアにRequestを渡し、ログイン成功・失敗、画像/APIの保護、署名改変・期限切れ・Secret変更、Cookie・CSRF・キャッシュ・ログアウトを検証する。

- [Pagesの認証ミドルウェア](https://developers.cloudflare.com/pages/functions/middleware/)
- [PagesのFail open / closed](https://developers.cloudflare.com/pages/functions/routing/#fail-open--closed)
- [Workersで静的ファイルより先に認証する](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)

### 参考：メールアドレスを限定するCloudflare Accessも併用する場合

以下は双方のメールアドレスが分かり、Cloudflare Accessも併用する場合の追加設定。共通パスワードのSecret設定は引き続き必要。今回のLINEで共有する運用では設定不要。


1. 自分のCloudflareアカウントでWorkersとZero Trustを利用できる状態にします。
2. リポジトリの直下で、Wranglerを使ってアップロードします。

   ```sh
   npx wrangler login
   npx wrangler deploy
   ```

   `wrangler.jsonc` は、最初のアップロード時に本番の `workers.dev` とバージョンURLの両方を無効にします。

3. Zero Trustで **One-time PIN** をログイン方法に追加します。Workers & Pages → このWorker → **Access** → **Protect this Worker behind Access** で **All traffic** を選び、許可ポリシーの **Emails** に二人のアドレスだけを登録します。対象はこのWorkerです。二人のアドレスはCloudflare側のポリシーにだけ登録します。
4. 保護が有効になったことを確認してから、`wrangler.jsonc` の `workers_dev` を `true` に変えて `npx wrangler deploy` を再実行します。`preview_urls` は `false` のままにします。
5. シークレットウィンドウで本番URLと `/media/galleria.webp` を開き、どちらも認証なしでは閲覧できないことを確認します。許可したアドレスでコードが受信でき、認証後にページと写真が表示されることを確認してからURLを渡します。

- [Worker単位のCloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker)
- [ワンタイムPINの設定](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)
- [workers.devとアクセス制御](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
