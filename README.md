# 12月23日クリスマス

公開用のファイルは `public/` に置いている。ビルドや追加パッケージは不要で、Cloudflareではこれまでどおり `public/` を公開する。

## 更新するファイル

| 内容 | ファイル |
| --- | --- |
| 日付・最新情報・エリアのタブ | `public/index.html` |
| 最新情報の表示件数・スクロール欄の高さ調整 | `public/updates.js` |
| 六本木の予定・リンク評価・お店・写真の出典 | `public/content/roppongi.html` |
| 二子玉川の予定・リンク評価・お店・写真の出典 | `public/content/futakotamagawa.html` |
| 神宮外苑・表参道の予定・リンク評価・お店・写真の出典 | `public/content/jingugaien.html` |
| 丸の内の本文（検討中） | `public/content/marunouchi.html` |
| 辰巳・台場の本文（検討中） | `public/content/tatsumi-odaiba.html` |
| 色・文字・余白・レイアウト | `public/style.css` |
| 全エリア共通のカフェカード・写真のレイアウト | `public/cafes.css` |
| 全エリア共通のイルミネーション・イベント写真 | `public/illuminations.css` |
| 散歩コース・店舗リンクの表示 | `public/routes.css` |
| エリア別のデフォルメ地図 | `public/media/route-エリア名.svg` |
| 全エリア共通の掲載説明・更新日の連動 | `public/publication.js` |
| ボタン・リンク・開閉・写真選択の共通スタイル | `public/controls.css` |
| 右下の操作パネル・演出設定の保存 | `public/page-tools.js` |
| 操作パネルの配置・スマホ表示 | `public/page-tools.css` |
| エリアタブ・URLハッシュ・キーボード操作 | `public/area-tabs.js` |
| スケート・イベント写真の切り替え・サムネイル | `public/galleries.js` |
| 背景色・昼夕夜の切り替え・Safariの背景追従 | `public/sky.js` |
| 雪・流れ星・サンタと軌跡 | `public/sky-effects.js` |
| キーボード操作時のフォーカス表示 | `public/accessibility.js` |
| リンク評価の星・点数・読み上げ表記 | `public/ratings.js` |
| 本文の読み込みと失敗時の表示 | `public/area-content.js` |
| 読み込みと各機能の初期化順序・連携 | `public/app.js` |
| 構造・参照・画像ファイルの一括チェック | `scripts/check_site.py` |

エリアのHTMLは本文だけのファイル。`head`・`body`・外側のタブパネルは書かず、画像やリンクの相対パスは `public/index.html` を基準にする（例：`media/写真.webp`）。既存のIDはタブ内リンクやスクリプトから参照するため維持する。

エリアを追加するときは `public/content/` に本文を作り、`index.html` の対応する `.area-panel` に `data-content="content/ファイル名.html"` と `aria-busy="true"` を付ける。本文を並列で読み込んでから、タブ・写真・空の演出を初期化する。あるエリアの取得に失敗しても、他のエリアは表示できる。

JavaScriptは通常の `defer` スクリプトとして読み込む。`app.js` が本文の取得後に評価・背景・写真・タブを初期化し、タブや写真レイアウトの変更時に背景の再計算を依頼する。各機能の状態やタイマーは、その機能のファイル内で管理する。

## エリア本文の共通構造

六本木・二子玉川・神宮外苑は、昼・夕方・夜を `.scene.scene-day`・`.scene.scene-sunset`・`.scene.scene-night` に分け、その内側を `.scene-inner` で囲む。新しいエリアもこの順序で作る。スケートの評価・写真操作は既存の `.skate-gallery`、ディナーは `.restaurants` と `.restaurant` を使う。

**エリア追加・更新時は、この構造に揃えることを必須とする。** 基本形は `public/content/futakotamagawa.html` を参照し、カフェ・ディナーカードは六本木とも照合する。同じ機能には同じタグ・クラス・入れ子・要素順を使い、エリアごとの独自構造を作らない。作業者向けの指示はルートの `AGENTS.md` にも記載している。

| 区分 | 必須の構造・順序 | 内容がある場合だけ追加するもの |
| --- | --- | --- |
| 全体 | `div.scene.scene-day` → `div.scene.scene-sunset` → `div.scene.scene-night`。各直下に `div.scene-inner` を1つ | 検討中のエリアは本文のみでよい |
| 昼 | `article.stop.day-stop` 内の `section.photo.meeting` と `nav.actions` → 次の `article.stop.day-stop` 内の `section.skate-gallery` → `section.walk-map` | 地図の前に、移動の時刻案内を `article.stop.day-stop` 内の `header.stop-header`・`p.stop-note`・`nav.actions` で追加可 |
| スケート | `section.skate-rating` → `details.skate-layout` → `div.gallery-stage` → `div.gallery-thumbnails` → `nav.actions` | 写真と操作リンクの間の `p.stop-note` |
| 夕方 | `section.cafe-section` → `article.stop.night-stop[data-stage="lights"]`。イルミ欄内にイベント単位の `section.light-gallery` | 複数イベントは同じギャラリーを追加。食後の候補にはその旨を明記 |
| カフェ | `header.stop-header`（時刻・h2）→ 店ごとの `article.cafe-card`（下記の共通構造） | 補足の `aside.cafe-card` |
| 夜 | `section.stop.night-stop.dinner-stop` → `footer[data-publication] > ul.credits-sources` | ディナーと出典の間の `details.extra`。食後のイベント写真もこの中に置く |
| ディナー | `header.dinner-header` → `div.restaurants > article.restaurant` | 六本木のように `section.restaurant-group` で店舗群を分け、h3と移動リンクを追加可 |
| レストラン | `a.restaurant-photo` → `div.restaurant-copy`。本文は `div.restaurant-meta` → h4店名 → `p.recommendation` → `div.course-meta` → `nav.actions` | 店名の後の `p.award`、コースの後の `p.course-caution`、本命表示 |

HTMLのインデントは2スペース。カフェ写真は `figure`・`a`・`img`、評価行は `div.skate-rating-row`・`dt`・`dd` をそれぞれ改行する。カフェの営業時間等の `div > dt + dd`、スケート写真の `figure > img`、ディナーカード内の短いメタ情報・操作リンクは、既存2エリアと同じ1行表記でよい。構造整理では本文・評価点・画像・リンク・既存IDを変更しない。

共通構造を変更する場合は、全エリア・このREADME・`scripts/check_site.py` を同時に見直す。チェックを通すために店舗別クラスや空の要素を足さず、情報の有無による任意要素だけを許容する。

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

スケートは既存の `.skate-gallery`・`.skate-layout`・`.skate-track`・`.skate-slide`、イベントは `.light-gallery`・`.gallery-layout`・`.gallery-track`・`.gallery-slide` を使用する。折りたたみ・横スクロールのスタイルと `galleries.js` の操作処理は共用し、エリア別・イベント別のJavaScriptを増やさない。`data-stage="lights"` は主たるイルミ欄の外側articleに1つだけ付け、イベントごとに重複させない。

夕方に行くイベントはイルミ欄、食後に行くイベントは「もう少し歩く？」の `details.extra` に掲載する。同じギャラリーを両方に重複掲載しない。六本木ヒルズのマーケット・けやき坂等の6枚は食後の欄に集約している。

### 散歩コースと店舗リンク

散歩コースは全エリアで独立した `section.walk-map` とし、昼の予定の最後に1つ置く。中はh2 → `div.route-overview`（SVG地図のfigureと `nav.route-stops`）→ 会場間の徒歩ルート → `details.route-destinations`（カフェ・ディナー別の店舗への徒歩ルート）の順にする。地図は `public/media/route-エリア名.svg` に分け、位置関係の概略・縮尺不同であることを明記する。地図の番号と予定リンクの番号を対応させ、実線を基本の移動、破線を寄り道や別候補に使う。

各店舗の移動リンクは地図の項目に集約し、店舗カードへ混在させない。カフェとディナーの実店舗カードは `nav.actions.store-actions` に次の4項目を同じ順序で置く。

| 項目 | `data-store-action` | リンク先 |
| --- | --- | --- |
| 店舗情報 | `info` | 公式店舗案内または該当店舗の食べログ |
| メニュー・コース | `menu` | 掲載メニュー・コース詳細 |
| 利用・予約 | `booking` | 公式予約ページ・電話・利用案内。予約不可が確認済みなら `span.action-unavailable` で「予約不可」と表示 |
| 写真 | `photos` | 該当店舗の写真一覧 |

存在しない予約URLを作らない。補足だけのカード（ディナーのデザート説明・「温かい飲み物」等）は4項目の対象外。予定リンクで閉じた寄り道内のイベントへ移動した場合、`area-tabs.js` がそのdetailsを開いてから移動先を表示する。操作パネルの「散歩コース」からも各エリアの地図に移動できる。

### 写真・掲載情報の共通説明と更新日

**各エリアのfooterにベタ書きするのは出典のリストだけとする。** `footer[data-publication] > ul.credits-sources` にエリア固有の出典・ライセンス・撮影年を残し、共通の見出し・説明・更新日を複製しない。`publication.js` が本文読み込み後に共通の `details.credits` を作り、各エリアの出典リストを収める。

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

リンク評価の点数は、各 `.skate-rating-row` の `data-score="4"` のような1〜5の値だけを編集する。`data-rating` と説明側の `data-rating-note` を同じキーにする。星の欄の `dd` と説明見出しの `dt` は空にし、`ratings.js` が同じ点数から生成する。説明本文で点数を出す場合は `<span data-rating-score></span>` を使う。スケート写真の列数も `galleries.js` がサムネイル数から設定するため、`--gallery-count` の手入力は不要。

夜の演出はページ表示ごとに抽選する。雪は1/3、その雪が選ばれた場合にサンタのそりをさらに1/10で抽選（全体では1/30）。流れ星は夜の背景で10秒後、そりは雪が降る夜の背景で15秒後に7秒かけて横切り、それぞれ一度だけ表示する。昼の背景や非表示タブへ移ると待機・表示を中止し、未表示なら夜へ戻ってから待ち直す。動きを減らす設定では演出を表示しない。そりのシルエットは `public/media/santa-sleigh.svg`。飛行中はそりの後ろから金粉をまき、粒はその場に残って1.6〜3.4秒で消える。

最新情報は `index.html` の `.updates-list` に新しい順で追加する。各項目はエリア名の `.updates-area` と本文の `p` で構成する。初期状態は閉じ、開くと最新3件を表示して4件目以降を欄内でスクロールする。件数と表示範囲は `updates.js` が自動計算するため、件数ごとの高さ指定は不要。内容を更新したら `time[data-site-updated]` の `datetime` を変更する。

操作部品の色・余白・状態表示は `controls.css` にまとめる。ボタン相当の操作領域は高さ・幅ともに最小44px相当、操作テキストは14px相当以上。夜背景と明るいカードで配色を切り替え、選択中・ホバー・押下中・キーボードフォーカスを区別する。文章中の出典リンクは下線付きのテキストリンクとして扱う。

右下の操作パネルは初期状態で閉じ、本文の読み込み後に表示する。エリアの選択肢は既存のタブから生成し、`area-tabs.js` が返す選択関数で切り替える。予定への移動先は表示中のエリアの `data-stage` と `.dinner-stop` から取得するため、未作成の項目は操作不可になる。Escape・閉じる操作では起動ボタンへ、予定への移動では移動先へフォーカスを戻す。外側のクリックやパネル外へのフォーカス移動でも閉じる。

演出設定は `page-tools.js` の `initializeEffectsPreference()` で一元管理し、`christmas2026.effects` というlocalStorageキーにオン・オフだけを保存する。保存不可でもそのページでは操作できる。端末の動きを減らす設定を優先し、演出オフでは雪・流れ星・そり・星の点滅を停止する。昼夕夜の色の切り替えと、ページ表示ごとの抽選結果・一度限りの表示状態は維持する。URLコピーが使えない場合は、選択済みのURL入力欄を表示する。

## 手元で見る

リポジトリの直下で次を実行し、ブラウザーで `http://127.0.0.1:8000/` を開く。

```sh
py -3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

macOS/Linuxでは `py -3` を `python3` に読み替える。本文をHTTPで読み込むため、HTMLファイルの直接オープンではなく、このURLから見る。JavaScriptを有効にしておく。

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
```

## 二人だけのURLにする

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
