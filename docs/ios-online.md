# iPhone版オンライン対戦
- 四麻・三麻・チンチロのルームは、既存のサーバー主導エンジンを使用。接続情報の交換・同一Wi-Fi・確認用パスワードは不要。
- 月額商品 `net.mahjongmania.houseki.online_monthly`。アプリがApple署名済みのStoreKitトランザクションを固定HTTPSエンドポイントに送り、サーバーがApple公式ライブラリで検証した上でApp Store Server APIの最新契約状況を照会する。期限切れ、返金、無効、他商品は拒否。
- `/ios/session` は10分以内（または契約の有効期限まで）のHttpOnlyセッションCookieを発行。ルームトークンと起動ごとに変わる購読の匿名HMAC識別子を照合する。Appleの生の取引情報は照会時のみ処理し、保存・ログ出力しない。個人情報の入力欄はなく、表示名は席ごとに匿名で自動生成する。独自会員登録なし。Android側ではGoogle Playの購入管理を利用し同じデータ最小化を適用する（Androidの課金連携は別途実装）。Production・Sandbox・従来のWeb確認ルームは分離。再接続は同じ購読の席を復元する。
- 継続作業中にサーバーが再起動するとルームが失われる（現在の無料Renderサービスはメモリ内保持）。追加の有料サーバーは無断契約しない。
- Renderの既存ビルドコマンドを維持し、Render環境だけでApple公式ライブラリとApple PKIの公開ルート証明書を準備する。
- Renderの非公開環境: `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_FILE`（Render Secret File、例 /etc/secrets/houseki-iap.p8）、または `APPLE_IAP_KEY_P8_BASE64`。別途 `IOS_ONLINE_ENABLED=true` を設定するまで月額販売を開始しない。鍵をGitに保存しない。
- 本番の公開前にTestFlight Sandbox購入、購入復元、端末間対局、返金・期限切れ後の失効を確認。商品価格はApple側で設定。
- 正式公開までは従来Webの確認用機能を維持。正式公開後はWeb/GitHub Pagesを体験版（四麻ハード、三麻宝石麻雀のみ合計10対局）とインストールリンクに変更し、Renderの一般向け入口も案内・体験への誘導のみとする。アプリ専用の /ios/ 接続経路は維持する。ストア公開確認前に従来Webを閉じない。Render側は公開後に `PUBLIC_APP_RELEASED=true` を設定すると一般向けの入口がGitHub Pagesへ転送され、従来の対戦APIが停止する。
