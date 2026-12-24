# アプリ内オンライン対戦

`MainActivity` の対戦リンクから `OnlineActivity` を開き、四麻・三麻・チンチロのオンライン画面をアプリ内で表示する。認証画面と対局は同じHTTPSオリジン・同じCookieで進める。「アプリに戻る」で元のローカル画面に戻る。

オンライン側は `houseki-mahjong-online.onrender.com` のHTTPSだけを許可する。ローカル対局のAndroid JavaScriptブリッジはオンラインWebViewには登録しない。HTTP、外部ホスト、ユーザー情報付きURL、非標準ポート、file/javascript URLを拒否する。通信失敗時には再接続とアプリに戻る操作を用意する。

## 検証APK

```sh
node scripts/bundle.js
gradle -p android-online-preview assembleDebug
```

Android SDK 36とJDK 17以上が必要。`android-online-preview/local.properties` にSDKの場所を指定する。生成先は `android-online-preview/app/build/outputs/apk/debug/app-debug.apk`。

検証版のapplicationIdは `hoseki.mahjong.onlinepreview`。以前配布した `hoseki.mahjong` の更新APKではなく、別アプリとしてインストールする。最新版の正式Androidプロジェクトが作業環境にないため、このリポジトリに残る試作ラッパーへ接続処理を実装した。正式版へ反映する際は、最新版プロジェクトの共有・ファイル読込・広告などの既存機能と統合し、従来の署名工程でビルドする。

URL制限は `node --test test/android-online-navigation.test.js` で実行検証する。APKのコンパイル・署名・ManifestとWeb画面の接続は確認するが、Android実機での操作は未確認。
