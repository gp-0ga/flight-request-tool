# flight-request-tool

北海道内の空港間を移動する出張の際、航空券予約依頼メッセージをTeams貼り付け用に作成する個人用ツール。出発地/目的地・往復or片道・日付・便を選ぶと、事務担当に送る依頼文が自動生成され、コピーやカレンダー一括登録ができる。

## 技術構成

Vite + React + TypeScript + Tailwind CSS + shadcn/ui。ルーターなし・単一ページのSPA。バックエンドは持たず、便・空港データは[src/data/flights.ts](src/data/flights.ts)・[src/data/airports.ts](src/data/airports.ts)にハードコードされた静的データ（出典・更新時期の注意点はファイル内コメント参照）。

## デプロイ構成

- `master`へのpushで[.github/workflows/deploy.yml](.github/workflows/deploy.yml)（GitHub Actions）が自動実行され、GitHub Pagesへ本番反映される
- 本番URL: https://gp-0ga.github.io/flight-request-tool/
- GitHub PagesはリポジトリのサブパスHTTPS配信（`https://<user>.github.io/<repo>/`）のため、[vite.config.ts](vite.config.ts)に`base: '/flight-request-tool/'`が必須。これがないとビルド後のJS/CSSの絶対パス参照(`/assets/...`)が本番で404になる
- GitHub側の設定として、Settings → Pages → Source が「GitHub Actions」になっている必要がある（すでに設定済み。リポジトリを作り直す場合は再設定が必要）

## ブランチ運用

- `master` = 本番。pushすると即座にGitHub Pagesへ反映されるため、動作確認済みの変更のみをマージする
- `feature/tweaks` = 機能追加・修正の作業ブランチ。ここでコミットを積み、確認できたら`master`に`--no-ff`でマージしてpushする
- ドキュメントのみの変更など、ビルド成果物に影響しない変更は`master`に直接コミットしてよい

## iPhone実機確認用のプレビュー公開（Surge）

GitHub Pagesとは別に、モバイル（特にiOS Safari）での見た目・挙動を実機で確認したい場合はSurgeに仮公開できる。

```bash
npx vite build --base=./   # 相対パスでビルド(vite.config.tsは変更しない)
surge ./dist flight-request-tweaks.surge.sh
```

Surgeはドメイン直下配信のため、GitHub Pages用の`base: '/flight-request-tool/'`のままビルドするとアセットが404になる。`--base=./`で一時的に相対パスビルドを作るのがポイント。`vite.config.ts`自体は変更・コミットしない。

## 航空券とJR特急券の並べて比較ページ

PCで航空券とJR特急券を見比べるための静的ページ[public/compare/index.html](public/compare/index.html)（本番: https://gp-0ga.github.io/flight-request-tool/compare/）。ビルド不要の単一HTMLで、Viteが`dist/compare/`へそのままコピーする。

- 2つのツールは独立したリポジトリ・独立したサイトのまま。比較ページは両方を`<iframe>`で並べるだけで、ツール同士の状態は共有しない
- iframeのURLは`/flight-request-tool/?embed=1`と`/train-request-tool/?embed=1`（ルート相対）。GitHub Pagesの同一オリジン(`gp-0ga.github.io`)で配信されるので、クリップボード・カレンダー登録もそのまま動く
- `?embed=1`を付けると各ツールは交通手段の切替ナビ(`isEmbedded`)を隠す。JRツール側にも同じ処理がある
- `lg`(1024px)以上は左右2カラム。未満はタブ切替で、表示中のタブのiframeだけ読み込む。スマホでの通常利用は従来どおり各ツールの切替タブ（別サイトへのリンク）で、「並べて比較」リンクは`lg`以上でのみ表示する
- **左右の高さ合わせ**: 各ツールの主要な段に`data-align="header|notice|form|preview"`を付けてあり、比較ページのスクリプトが同一オリジンのiframe内のこれらを測って、高いほうに合わせて`min-height`を設定する（ResizeObserver/MutationObserverで内容の変化に追従。タブ切替の狭い画面では何もしない）。両ツールの`data-align`と段の順序（見出し→確認日の帯→入力カード→プレビューカード）を変える場合は、この処理も確認すること
- JRツールのURLを変える場合は、このページのiframe URLも更新すること

## カレンダー登録の実装メモ

「カレンダーに登録」は、全端末でGoogleカレンダーの登録パネルを開閉する（[App.tsx](src/App.tsx)の`handleAddToCalendar`）。会社のPC/iPhoneなど、ブラウザの標準アカウントがGoogleカレンダーの登録先と違う端末でも使えるようにするための構成:

- **登録先アカウント**: パネル内の「登録先のGoogleアカウント（メールアドレス）」に入力する。[src/lib/googleAccount.ts](src/lib/googleAccount.ts)がlocalStorage（キー`travel-request-tools:google-account`）に保存し、GoogleカレンダーのURLに`authuser=<メール>`を付ける（`withGoogleAccount`）。未入力・形式不正なら何も付けない。**メールアドレスはソースに書かない**（このリポジトリは公開のため）。航空券ツールとJR特急券ツールは同一オリジンなので、一度の入力で両方に反映される
- **1件ずつリンクで開く**: 往復は2件になり、複数タブの自動起動はブロックされやすいので`window.open`は使わず、便ごとのリンクを一覧表示する。リンクは`calendar.google.com/calendar/render?action=TEMPLATE...`（ローカル時刻+`ctz=Asia/Tokyo`。UTC変換する.ics用の`toIcsUtc`とは別物）
- **予備の.ics**: パネル下の「標準のカレンダー用(.ics)で保存」（`handleDownloadIcs`）。iOSはBlob + `download`属性だと「ファイルに保存」に落ちるため、`download`属性を付けずBlob URLへ`location.href`で遷移する。`data:` URLへのnavigateはChromiumでブロックされるため、この経路は実機(iPhone Safari)での確認が必須
- PC用とモバイル用で同じパネルを2か所に置くため、入力欄のidは`renderCalendarRegistrationLinks`の引数で重複させない
- `authuser`による登録先の切替は、実際の会社端末での確認が必要（開発環境では確認できない）

`.ics`はRFC5545準拠のため、改行は`\r\n`のみ、`METHOD:PUBLISH`を付与、`UID`は`crypto.randomUUID()`でグローバルに一意化、75オクテット超の行はUTF-8バイト境界を壊さず折り返す(日本語の便名・空港名が長くなりがちなため特に重要)。

## 対応ダイヤ期間外の扱い

便データの対応期間(`SCHEDULE_VALID_FROM`〜`SCHEDULE_VALID_TO`)の外の日付でも、ツールは通常どおり使える（[src/data/flights.ts](src/data/flights.ts)の`getFlightsForDate`）:

- 期間外は、期間の端で有効なダイヤを**暫定表示**する。後ろなら「`operatingTo`も`operatingDates`もない便」、前なら「`operatingFrom`も`operatingDates`もない便」を、曜日・月の条件だけ引き継いで出す（期限や運航日の指定がある便は期間外では確実でないため除く）
- 画面には赤字のエラーではなく控えめな注記（「期間外のため暫定表示」）を出す。候補が全くない場合も、便を指定せずに依頼文を作成できる
- **事務担当へ送る依頼文には、期間外の案内を入れない**（`noFlightMessage`は期間外では空を返す）。利用者向けの案内が依頼文に混ざらないようにするため

## ダイヤ更新ボタンとANA運航分の自動更新

画面上部の帯（常に表示）の「ダイヤ更新」ボタンは、GitHub Actionsの`Update flight schedule`（[.github/workflows/update-flight-schedule.yml](.github/workflows/update-flight-schedule.yml)）の実行ページ（`SCHEDULE_UPDATE_URL`）を開く。静的サイトにはサーバーがなく、ブラウザから他社サイトの読み取りもできないため、更新はActions側で行い、アプリ側は入口のボタンだけを持つ。トークンなどの認証情報はアプリに持たせない。

- 更新処理は[scripts/update-ana-schedule.mjs](scripts/update-ana-schedule.mjs)。ANAのPDFだけが対象で、JAL・HACは自動取得できないため手動（手順は[docs/FLIGHT_SCHEDULE_UPDATE.md](docs/FLIGHT_SCHEDULE_UPDATE.md)）
- 変更はPull Requestで確認してからマージする（マージで本番反映）。PDFの書式変更などで解析結果が明らかにおかしいときは、データを変えずに異常終了する
- ANA運航分(NH便)の書き方を変えるとき（`operatingFrom`/`operatingTo`の付け方など）は、このスクリプトとテスト（`npm test`）も合わせて直す。`flights.ts`の各便は1行1オブジェクトの書式を保つこと（スクリプトが行単位で書き換える）

## 復路の空港を個別に変更できる機能

往路と復路で使う空港が異なるケース(自宅近くに複数空港があり、便によって行き帰りで異なる方を使う等)に対応するため、復路の出発地/目的地は往路と独立して設定できる（[App.tsx](src/App.tsx)の`inboundAirports`state）。通常時(`inboundAirports === null`)は往路の反転(目的地→出発地)を自動で使い、UIも往路と同じ簡潔な表示のまま。「復路の空港を個別に変更」を押すと`inboundAirports`に値が入り、専用の出発地/目的地セレクトが展開される。一度個別設定すると、往路を後から変更しても連動しなくなる(独立した値として保持される)。「×」で閉じると`null`に戻り、通常の反転表示に戻る。

## PC幅でのレイアウト

`lg`ブレークポイント(1024px)未満はモバイル向けレイアウトのまま変更していない。`lg`以上では:

- フォームとメッセージプレビューを2カラムで横並び表示し、右カラム(プレビュー)を左カラムと同じ高さまで伸ばして、コピー/カレンダー登録ボタンをプレビューカード下部に内包する(モバイル用の下部固定バーは`lg:hidden`で非表示にする)。ボタン列自体は`actionButtons`として1箇所で定義し、モバイル用の固定バーとPC用のカード内配置の両方で使い回している
- コンテナ幅・文字サイズをモバイル比+25%にしている(`max-w-[70rem]`、各要素に`lg:text-[...]`)。Tailwindの`text-*`ユーティリティは常にルート基準の`rem`指定で祖先の`font-size`に連動しないため、コンテナに一括でfont-sizeを設定する方法は効かず、各テキスト要素に個別で`lg:text-[...]`を付与する必要がある

## モバイルレイアウトの注意点

ネイティブの`<input type="date">`等はブラウザ(特にiOS Safari)ごとに固有の最小幅を持ち、flex/gridの子要素にしても`min-w-0`がないと隣の要素と重なることがある。横並びにする入力欄は固定の2カラムグリッドではなく`grid-cols-1 sm:grid-cols-2`のように狭幅で縦積みにする構成が安全（本プロジェクトでも実際にこれが原因の表示崩れを踏んだ）。この種の知見は個人用ツール全般に一般化して`ui-mockup-web`スキル（`~/.claude/skills/ui-mockup-web/SKILL.md`）としてまとめてある。
