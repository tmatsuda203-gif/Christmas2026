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
| ボタン・リンク・開閉・写真選択の共通スタイル | `public/controls.css` |
| タブ・写真の切り替え・雪・流れ星 | `public/story.js` |
| 本文の読み込みと失敗時の表示 | `public/area-content.js` |
| 読み込みと画面初期化の順序 | `public/app.js` |

エリアのHTMLは本文だけのファイル。`head`・`body`・外側のタブパネルは書かず、画像やリンクの相対パスは `public/index.html` を基準にする（例：`media/写真.webp`）。既存のIDはタブ内リンクやスクリプトから参照するため維持する。

エリアを追加するときは `public/content/` に本文を作り、`index.html` の対応する `.area-panel` に `data-content="content/ファイル名.html"` と `aria-busy="true"` を付ける。本文を並列で読み込んでから、タブ・写真・空の演出を初期化する。あるエリアの取得に失敗しても、他のエリアは表示できる。

夜の演出はページ表示ごとに抽選する。雪は1/3、その雪が選ばれた場合にサンタのそりをさらに1/10で抽選（全体では1/30）。流れ星は夜の背景で10秒後、そりは雪が降る夜の背景で15秒後に7秒かけて横切り、それぞれ一度だけ表示する。昼の背景や非表示タブへ移ると待機・表示を中止し、未表示なら夜へ戻ってから待ち直す。動きを減らす設定では演出を表示しない。そりのシルエットは `public/media/santa-sleigh.svg`。飛行中はそりの後ろから金粉をまき、粒はその場に残って1.6〜3.4秒で消える。

最新情報は `index.html` の `.updates-list` に新しい順で追加する。各項目はエリア名の `.updates-area` と本文の `p` で構成する。初期状態は閉じ、開くと最新3件を表示して4件目以降を欄内でスクロールする。件数と表示範囲は `updates.js` が自動計算するため、件数ごとの高さ指定は不要。内容を更新したら見出しの更新日も変更する。

操作部品の色・余白・状態表示は `controls.css` にまとめる。ボタン相当の操作領域は高さ・幅ともに最小44px相当、操作テキストは14px相当以上。夜背景と明るいカードで配色を切り替え、選択中・ホバー・押下中・キーボードフォーカスを区別する。文章中の出典リンクは下線付きのテキストリンクとして扱う。

## 手元で見る

リポジトリの直下で次を実行し、ブラウザーで `http://127.0.0.1:8000/` を開く。

```sh
py -3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

macOS/Linuxでは `py -3` を `python3` に読み替える。本文をHTTPで読み込むため、HTMLファイルの直接オープンではなく、このURLから見る。JavaScriptを有効にしておく。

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
