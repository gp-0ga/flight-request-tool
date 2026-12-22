# 航空便データ更新手順

このツールはバックエンドを持たない静的SPAなので、航空便データはリポジトリ内の `src/data/flights.ts` を更新してデプロイします。

## 0. 「ダイヤ更新」ボタン(ANA運航分の自動更新)

アプリ上部の帯にある「ダイヤ更新」ボタンは、GitHubの実行ページ（`Update flight schedule`）を開く。そこで「Run workflow」を押すと次の処理が走る。

1. ANA公式の北海道エリア時刻表(PDF)を取得し、`pdftotext`でテキスト化する（`scripts/update-ana-schedule.mjs`）
2. アプリのANA運航分(NH便)と照合する。公式と違う便だけを`src/data/flights.ts`で書き換え、`SCHEDULE_DATA_VERSION`を今日にする
3. 公式サイトの内容に変化があれば`data/flight-source-status.json`も更新する
4. 変更があるときだけ、検証（`npm test`・`flights:check`・`lint`・`build`）を通して確認用のPull Requestを作る。**マージすると本番に反映される**。変更がなければ何も作らず、実行結果の画面に「変更なし」と出る

自動では扱わないもの（PRの本文／実行結果の画面に残る）:

- **JAL・HAC運航分**: 公式サイトが自動取得を拒否する（HACはJALの検索フォームへ遷移するだけ）ため、手動で確認する。`SCHEDULE_VALID_TO`もJAL・HACを確認できるまで延ばさない
- 備考付き（運航日指定など）の便、データ側に曜日・運航日の条件が入っているNH便

ローカルで試す場合（`pdftotext`が必要。サンドボックスなどプロキシ経由なら`NODE_USE_ENV_PROXY=1`を付ける）:

```bash
npm run flights:update -- --dry-run        # 書き換えずに結果だけ見る
npm run flights:update -- --pdf-dir <dir>  # 取得済みのPDF(timetable_hokkaido_*.pdf)で実行
npm test                                   # 解析・更新ロジックのテスト
```

初回に、リポジトリのSettings → Actions → General →「Workflow permissions」で、Actionsによる Pull Request の作成が許可されている必要がある。許可されていない場合、ブランチ(`auto/update-flight-schedule-*`)はpushされ、実行結果の画面にPR作成用のリンクが出る。

## 1. 変更通知

次の2種類で変更に気づけるようにしています。

- GitHub Actions `Monitor flight schedule sources`
  - 毎朝6時（日本時間）に公式ソースを取得し、取得できたページは本文のSHA-256ハッシュと `ETag` / `Last-Modified` を確認します。自動取得を拒否するサイトはHTTPステータスの変化を監視します。
  - 前回スキャンとの差分がある場合は `npm run flights:scan` が失敗し、Actions 上で確認が必要だと分かります。
- アプリ画面上部の帯（常に表示）
  - 「便データ確認日：`SCHEDULE_DATA_VERSION`（`SCHEDULE_VALID_TO`まで対応）」を表示します。
  - `SCHEDULE_VALID_TO` の14日前以降は「・残りN日」を、期限切れ後は「対応ダイヤ期間を過ぎています（直近のダイヤで暫定表示）」を表示します。
  - 公式サイトへのリンクと「ダイヤ更新」ボタン（上の「0.」の実行ページを開く）があります。

## 2. 公式ソース確認

アプリ画面の通知パネル、または `src/data/flights.ts` の `SCHEDULE_SOURCE_LINKS` から公式ソースを開きます。

- ANA 北海道内路線時刻表
- JAL 国内線 運航路線・時刻表
- HAC 時刻表・発着案内

公式サイトで対象期間、便名、発着時刻、運航曜日、運休日を確認します。

## 3. データ更新

編集対象:

- `src/data/flights.ts`

更新する主な項目:

- `SCHEDULE_LAST_VERIFIED`
- `SCHEDULE_VALID_FROM`
- `SCHEDULE_VALID_TO`
- `SCHEDULE_DATA_VERSION`
- `SCHEDULE_SOURCE_LINKS`
- `FLIGHTS`

`SCHEDULE_DATA_VERSION` は、便データの内容を変えた日付に更新してください。これが変わると、利用者には更新通知が表示されます。

## 4. 検証

```bash
npm run flights:check
npm run lint
npm run build
```

公式ソース自体の変化を見る場合:

```bash
npm run flights:scan
```

初回または公式ソースの公開内容が変わった場合、`data/flight-source-status.json` が更新され、コマンドは確認を促すために失敗します。内容を確認して問題なければ、その更新されたスナップショットもコミットしてください。

## 5. 公開前確認

- 代表区間で往路・復路の便が選べること
- 日付により曜日限定便が出たり消えたりすること
- 期間外の日付で警告が出ること
- メッセージプレビューとカレンダー登録内容が更新後の便名・時刻になっていること

## 6. 公開

`feature/tweaks` で検証後、`master` にマージして push します。`master` への push で GitHub Pages の本番デプロイが走ります。
