# 12月23日クリスマス

公開用のHTML・CSS・JavaScriptと写真は `public/` に置いている。情報更新欄は `public/index.html` の `id="updates"`。

## 手元で見る

リポジトリの直下で次を実行し、ブラウザーで `http://127.0.0.1:8000/` を開く。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

HTML単体で開ける `preview.html` は配布用の `roppongi-date-cloudflare.zip` に収録。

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
