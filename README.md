# 12月23日クリスマス

公開用のファイルは `public/` に置いている。ビルドや追加パッケージは不要で、Cloudflareではこれまでどおり `public/` を公開する。

## 更新するファイル

| 内容 | ファイル |
| --- | --- |
| 日付・最新情報・エリアのタブ | `public/index.html` |
| 最新情報の表示件数・スクロール欄の高さ調整 | `public/updates.js` |
| 六本木の予定・リンク評価・お店・写真の出典 | `public/content/roppongi.html` |
| 二子玉川の予定・リンク評価・お店・写真の出典 | `public/content/futakotamagawa.html` |
| 神宮外苑の本文（検討中） | `public/content/jingugaien.html` |
| 丸の内の本文（検討中） | `public/content/marunouchi.html` |
| 辰巳・台場の本文（検討中） | `public/content/tatsumi-odaiba.html` |
| 色・文字・余白・レイアウト | `public/style.css` |
| 全エリア共通のカフェカード・写真のレイアウト | `public/cafes.css` |
| ボタン・リンク・開閉・写真選択の共通スタイル | `public/controls.css` |
| エリアタブ・URLハッシュ・キーボード操作 | `public/area-tabs.js` |
| スケート写真の切り替え・サムネイル | `public/galleries.js` |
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

六本木・二子玉川は、昼・夕方・夜を `.scene.scene-day`・`.scene.scene-sunset`・`.scene.scene-night` に分け、その内側を `.scene-inner` で囲む。新しいエリアもこの順序で作る。スケートの評価・写真操作は既存の `.skate-gallery`、ディナーは `.restaurants` と `.restaurant` を使う。

背景の変化を判定する位置は、各エリアに次の目印を1つずつ付ける。表示用のIDやクラスを変更しても、目印は維持する。検討中のエリアには付けない。

| 位置 | 属性 |
| --- | --- |
| スケートの `.skate-gallery` | `data-stage="skate"` |
| カフェの `.stop-header` | `data-stage="cafe"` |
| イルミネーションの `.stop` | `data-stage="lights"` |

カフェ欄は `.cafe-section` の先頭に `.stop-header`（時刻・h2見出し）を置き、各店を次の順序で記載する。HARBSも他店も同じ構造を使う。

1. `article.cafe-card`：`aria-labelledby` で店名のh3と関連付ける。
2. `header.cafe-card-header`：`.cafe-location`（種類・フロア）、h3（店名）。
3. `div.cafe-gallery`：`.cafe-photos` 内に写真ごとのfigureを置く。その下の `.cafe-photo-source` に出典を書く。写真がなければ全体を省略する。
4. `div.cafe-card-body`：`.cafe-recommendation`（短いおすすめ）、`dl.cafe-facts`（営業時間・予約条件）、`nav.actions`（公式案内・予約）。写真のない補足カードでは基本情報も省略できる。

写真は枚数にかかわらず `.cafe-photos` を使い、各figureの内側を `a > img` とする。列数は画面幅と枚数から自動調整され、店舗別・枚数別の専用クラスは不要。写真の下には必ず `.cafe-photo-source`、本文には `.cafe-recommendation` と `dl.cafe-facts` を置く。新規IDは `marunouchi-cafe-title` のように「エリア名-役割」とし、別エリアと重複させない。カフェ見出しも `roppongi-cafe-title`・`futakotamagawa-cafe-title` の命名に揃えている。ディナーのデザート補足は `aside.cafe-card` として同じ内側の構造を使う。

リンク評価の点数は、各 `.skate-rating-row` の `data-score="4"` のような1〜5の値だけを編集する。`data-rating` と説明側の `data-rating-note` を同じキーにする。星の欄の `dd` と説明見出しの `dt` は空にし、`ratings.js` が同じ点数から生成する。説明本文で点数を出す場合は `<span data-rating-score></span>` を使う。スケート写真の列数も `galleries.js` がサムネイル数から設定するため、`--gallery-count` の手入力は不要。

夜の演出はページ表示ごとに抽選する。雪は1/3、その雪が選ばれた場合にサンタのそりをさらに1/10で抽選（全体では1/30）。流れ星は夜の背景で10秒後、そりは雪が降る夜の背景で15秒後に7秒かけて横切り、それぞれ一度だけ表示する。昼の背景や非表示タブへ移ると待機・表示を中止し、未表示なら夜へ戻ってから待ち直す。動きを減らす設定では演出を表示しない。そりのシルエットは `public/media/santa-sleigh.svg`。飛行中はそりの後ろから金粉をまき、粒はその場に残って1.6〜3.4秒で消える。

最新情報は `index.html` の `.updates-list` に新しい順で追加する。各項目はエリア名の `.updates-area` と本文の `p` で構成する。初期状態は閉じ、開くと最新3件を表示して4件目以降を欄内でスクロールする。件数と表示範囲は `updates.js` が自動計算するため、件数ごとの高さ指定は不要。内容を更新したら見出しの更新日も変更する。

操作部品の色・余白・状態表示は `controls.css` にまとめる。ボタン相当の操作領域は高さ・幅ともに最小44px相当、操作テキストは14px相当以上。夜背景と明るいカードで配色を切り替え、選択中・ホバー・押下中・キーボードフォーカスを区別する。文章中の出典リンクは下線付きのテキストリンクとして扱う。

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

全エリアを結合した状態で、HTMLの閉じ忘れ、ID重複、参照先・ローカル画像の欠落、カフェカードの必須欄、写真とサムネイルの対応、評価点と説明の対応を確認する。問題があればファイル名・行番号と理由を表示し、終了コード1を返す。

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
