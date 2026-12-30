# Mikiri CPU比較テスト

Miaiの推論エンジンMikiri v2612と、同版の四麻・三麻モデルを使う任意の開発用テスト。通常のアプリCPUを自動で切り替える機能ではない。

## 実行

[Mikiri v2612](https://github.com/nanomena/mikiri/releases/tag/v2612) のLinux x64実行ライブラリと `mikiri.json` を `RUNTIME/native/Mikiri-2612-linux-x64/` に、四麻・三麻モデルを `RUNTIME/models/` に置く。同版ソースのPythonバインディングとNumPyを使う。公開SHA-256でモデルを検証してから実推論する。

```sh
node scripts/cpu/mikiri-benchmark.js --runtime=/path/to/runtime --bindings=/path/to/mikiri/bindings/python --mode=both --games=4 --out=/path/to/report.json
```

1シードにつき全開始席を交代し、Mikiri 1人対現行expert CPUで東風戦を行う。四麻は宝石・赤牌なしの通常点数ルール、三麻は現行の宝石なし点数三麻。`games=4` は四麻16対局・三麻12対局。モデルの順位目的や三麻の細則はアプリと完全同一ではないため、小標本の結果だけで強さを断定しない。

各対局の順位・点数、実推論回数、合法手への変換数、代替CPUへのフォールバックと理由を保存する。候補をアプリの合法手一覧に照合し、変換できなければ現行CPUを使う。モデルへ渡すのは本人の手牌と公開イベントのみで、他家の伏せ牌や未来の山は送らない。

## 初期結果

4シードの席交代比較では、四麻16対局の平均順位2.00、三麻12対局の平均順位1.667。四麻1176判断が変換成功、三麻759判断が成功し4判断が代替CPUへ戻った。あくまで初期結果。Mortalとの直接比較、宝石・祝儀ルールでの評価、Android端末上の推論速度は未計測。

エンジンはMIT。モデルは別の [Miai Model License 1.0](https://github.com/nanomena/mikiri/releases/download/v2612/MODEL-LICENSE.txt) で、Miai Mahjong by nanomena（https://riichi.miai.moe/）のモデルを無改変で使用する。モデルを配布する場合は同ライセンスとクレジットを同梱する。この変更にはモデルの配布やアプリへの同梱を含めない。
