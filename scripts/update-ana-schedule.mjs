// ANA公式の北海道エリア時刻表(PDF)から、航空券ツールのANA運航分(NH便)を更新する。
//
//   node scripts/update-ana-schedule.mjs                       公式サイトから取得して更新
//   node scripts/update-ana-schedule.mjs --text-dir <dir>      取得済みの pdftotext 出力(timetable_hokkaido_*.txt)で更新
//   node scripts/update-ana-schedule.mjs --pdf-dir <dir>       取得済みのPDF(timetable_hokkaido_*.pdf)で更新
//   オプション: --report <path> 結果のMarkdownを書き出す / --dry-run 便データを書き換えない
//
// 対象は ANA 運航分(NH便)のうち、備考のない通年運航の便だけ。次は自動では触らず、報告に残す:
//   - 備考(運航日指定など)のある便
//   - 曜日・運航日・月などの条件付きでデータに入っている便
//   - JAL・HAC運航分(公式サイトが自動取得を拒否するため。手動で確認する)
// 公式から取得できないときや、PDFの解析結果が明らかにおかしいときは、データを変えずに異常終了する。
import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

export const ANA_PAGE_URL = "https://www.ana.co.jp/ja/jp/guide/plan/airinfo/dom-timetable/"
const AIRPORT_BY_NAME = { 函館: "HKD", 釧路: "KUH", 稚内: "WKJ", 女満別: "MMB", 利尻: "RIS", 根室中標津: "SHB" }
const HEADING_PATTERN = /^\s*札幌（新千歳）→(\S+)\s{2,}(\S+)→札幌（新千歳）\s*$/
const FLIGHT_PATTERN = /(NH\d{4})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\s+([A-Z]{3,4})/g
const COMPLEX_KEYS = ["operatingDates", "operatingWeekdays", "operatingMonths", "nonOperatingDates"]
const KEY_ORDER = ["flightNo", "dep", "arr", "period", "operatingFrom", "operatingTo"]
// 解析結果がこれより少ないときは、PDFの書式が変わって解析に失敗したとみなす
const MIN_PARSED_FLIGHTS = 10

// ---------------------------------------------------------------- 日付
function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number)
  const result = new Date(Date.UTC(year, month - 1, day + days))
  return result.toISOString().slice(0, 10)
}

export function todayJst() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function periodFromFileName(name) {
  const match = name.match(/timetable_hokkaido_(\d{4})(\d{2})(\d{2})_(\d{4})(\d{2})(\d{2})/)
  if (!match) return null
  return { from: `${match[1]}-${match[2]}-${match[3]}`, to: `${match[4]}-${match[5]}-${match[6]}` }
}

// ---------------------------------------------------------------- PDF(テキスト化したもの)の解析
// 戻り値: { "CTS-HKD": [{ flightNo, dep, arr, operator, remark }], "HKD-CTS": [...], ... }
export function parseHokkaidoText(text) {
  const routes = {}
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(HEADING_PATTERN)
    if (!heading) continue
    const code = AIRPORT_BY_NAME[heading[1]]
    if (!code || AIRPORT_BY_NAME[heading[2]] !== code) continue // 北海道内の路線だけ
    const outKey = `CTS-${code}`
    const backKey = `${code}-CTS`
    routes[outKey] ??= []
    routes[backKey] ??= []

    // 見出しの次の「便名 出発 到着 運航社 備考」行から、左右の列の開始位置を得る
    const columnLine = lines[index + 1] ?? ""
    const columns = [...columnLine.matchAll(/便名/g)].map((match) => match.index)
    const rightStart = (columns[1] ?? Math.floor(columnLine.length / 2)) - 6

    for (let rowIndex = index + 2; rowIndex < lines.length; rowIndex += 1) {
      const row = lines[rowIndex]
      // 空行、または次の路線の見出し(「→」を含む行)で終わる。時刻表によってはセクション間に空行がない
      if (row.trim() === "" || row.includes("→")) break
      const matches = [...row.matchAll(FLIGHT_PATTERN)]
      matches.forEach((match, matchIndex) => {
        const next = matches[matchIndex + 1]
        const remark = row.slice(match.index + match[0].length, next ? next.index : row.length).trim()
        const flight = { flightNo: match[1], dep: match[2], arr: match[3], operator: match[4], remark }
        ;(match.index >= rightStart ? routes[backKey] : routes[outKey]).push(flight)
      })
    }
  }
  return routes
}

function issuedDate(text) {
  return text.match(/（(\d{4}年\d{1,2}月\d{1,2}日)現在）/)?.[1] ?? ""
}

// ---------------------------------------------------------------- flights.ts の解析
function evaluateEntry(line) {
  const body = line.trim().replace(/,\s*$/, "")
  return Function(`"use strict"; return (${body});`)()
}

// 戻り値: { lines, routes: { "CTS-HKD": { endLine, entries: [{ lineIndex, entry }] } } }
export function parseFlightsSource(source) {
  const lines = source.split("\n")
  const start = lines.findIndex((line) => line.startsWith("export const FLIGHTS"))
  if (start === -1) throw new Error("FLIGHTS が見つかりません")
  const routes = {}
  let current = null
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    const routeStart = line.match(/^ {2}"([A-Z]{3}-[A-Z]{3})": \[\s*$/)
    if (routeStart) {
      current = { endLine: -1, entries: [] }
      routes[routeStart[1]] = current
    } else if (current && /^ {2}\],?\s*$/.test(line)) {
      current.endLine = index
      current = null
    } else if (current && /^\s*\{ flightNo: /.test(line)) {
      current.entries.push({ lineIndex: index, entry: evaluateEntry(line) })
    } else if (line.startsWith("}") && !current) {
      break
    }
  }
  return { lines, routes }
}

export function serializeEntry(entry) {
  const keys = [...KEY_ORDER.filter((key) => key in entry), ...Object.keys(entry).filter((key) => !KEY_ORDER.includes(key))]
  const body = keys.map((key) => `${key}: ${JSON.stringify(entry[key])}`).join(", ")
  return `    { ${body} },`
}

function isComplex(entry) {
  return COMPLEX_KEYS.some((key) => key in entry)
}

function isActiveOn(entry, date) {
  if (entry.operatingFrom && date < entry.operatingFrom) return false
  if (entry.operatingTo && date > entry.operatingTo) return false
  return true
}

function signature(flight) {
  return `${flight.dep}-${flight.arr}`
}

function sameSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value))
}

// ---------------------------------------------------------------- 照合と更新計画
// periods: [{ from, to, routes, issued }](from の昇順)
// 戻り値: { changes, warnings, checked }
//   changes: [{ route, flightNo, replace: [{ lineIndex, newLine|null }], append: [line], before: [text], after: [text] }]
export function planChanges(parsedSource, periods) {
  const coverageStart = periods[0].from
  const coverageEnd = periods[periods.length - 1].to
  const changes = []
  const warnings = []
  const checked = []

  const routeKeys = new Set()
  for (const period of periods) for (const key of Object.keys(period.routes)) routeKeys.add(key)
  for (const key of routeKeys) {
    if (!parsedSource.routes[key]) warnings.push(`${key}: アプリにない路線のため対象外です。`)
  }

  for (const [route, info] of Object.entries(parsedSource.routes)) {
    const anaEntries = info.entries.filter(({ entry }) => entry.flightNo.startsWith("NH"))
    const flightNos = new Set(anaEntries.map(({ entry }) => entry.flightNo))
    for (const period of periods) for (const flight of period.routes[route] ?? []) flightNos.add(flight.flightNo)
    if (flightNos.size === 0) continue
    checked.push(route)

    for (const flightNo of [...flightNos].sort()) {
      const existing = anaEntries.filter(({ entry }) => entry.flightNo === flightNo)
      const expected = periods.map((period) => (period.routes[route] ?? []).find((flight) => flight.flightNo === flightNo) ?? null)

      const irregular = expected.find((flight) => flight?.remark)
      if (irregular) {
        warnings.push(`${route} ${flightNo}: 備考「${irregular.remark}」があるため自動では更新していません。手動で確認してください。`)
        continue
      }
      if (existing.some(({ entry }) => isComplex(entry))) {
        warnings.push(`${route} ${flightNo}: データに曜日・運航日の条件が入っているため自動では更新していません。手動で確認してください。`)
        continue
      }

      // 各時刻表期間の最初と最後の日で、データが公式と同じ時刻になっているかを比べる
      const differs = periods.some((period, periodIndex) =>
        [period.from, period.to].some((date) => {
          const actual = existing.filter(({ entry }) => isActiveOn(entry, date)).map(({ entry }) => signature(entry))
          const wanted = expected[periodIndex] ? [signature(expected[periodIndex])] : []
          return !sameSet(actual, wanted)
        })
      )
      if (!differs) continue

      // 公式の期間ごとの時刻を、同じ時刻が続く期間でまとめて区間にする
      const segments = []
      periods.forEach((period, periodIndex) => {
        const flight = expected[periodIndex]
        if (!flight) return
        const last = segments[segments.length - 1]
        if (last && signature(last) === signature(flight) && addDays(last.to, 1) === period.from) last.to = period.to
        else segments.push({ dep: flight.dep, arr: flight.arr, from: period.from, to: period.to })
      })
      const append = segments.map((segment, segmentIndex) => {
        const entry = {
          flightNo,
          dep: segment.dep,
          arr: segment.arr,
          period: Number(segment.dep.slice(0, 2)) < 12 ? "AM" : "PM",
          operatingFrom: segment.from,
        }
        // 最後の時刻表期間まで続く区間は、その先も同じダイヤが続く前提で終了日を付けない
        if (!(segmentIndex === segments.length - 1 && segment.to === coverageEnd)) entry.operatingTo = segment.to
        return serializeEntry(entry)
      })

      // 既存の便: 時刻表の期間より前に終わるものは残し、前から続くものは期間の直前で終わらせ、期間内のものは置き換える
      const replace = []
      for (const { lineIndex, entry } of existing) {
        if (entry.operatingTo && entry.operatingTo < coverageStart) continue
        if (entry.operatingFrom && entry.operatingFrom > coverageEnd) continue
        if (!entry.operatingFrom || entry.operatingFrom < coverageStart) {
          replace.push({ lineIndex, newLine: serializeEntry({ ...entry, operatingTo: addDays(coverageStart, -1) }) })
        } else {
          replace.push({ lineIndex, newLine: null })
        }
      }
      changes.push({
        route,
        flightNo,
        replace,
        append,
        before: existing.map(({ lineIndex }) => parsedSource.lines[lineIndex].trim()),
        after: [
          ...replace.filter((item) => item.newLine).map((item) => item.newLine.trim()),
          ...existing
            .filter(({ entry }) => (entry.operatingTo && entry.operatingTo < coverageStart) || (entry.operatingFrom && entry.operatingFrom > coverageEnd))
            .map(({ lineIndex }) => parsedSource.lines[lineIndex].trim()),
          ...append.map((line) => line.trim()),
        ],
      })
    }
  }
  return { changes, warnings, checked }
}

// 更新計画を flights.ts のソースに反映して、新しいソースを返す
export function applyChanges(parsedSource, changes, today) {
  const replaceByLine = new Map()
  const appendByRoute = new Map()
  for (const change of changes) {
    for (const item of change.replace) replaceByLine.set(item.lineIndex, item.newLine)
    appendByRoute.set(change.route, [...(appendByRoute.get(change.route) ?? []), ...change.append])
  }
  const endLines = new Map(Object.entries(parsedSource.routes).map(([route, info]) => [info.endLine, route]))
  const output = []
  parsedSource.lines.forEach((line, index) => {
    const route = endLines.get(index)
    if (route && appendByRoute.has(route)) output.push(...appendByRoute.get(route))
    if (replaceByLine.has(index)) {
      const newLine = replaceByLine.get(index)
      if (newLine !== null) output.push(newLine)
    } else {
      output.push(line)
    }
  })
  let source = output.join("\n")
  if (changes.length > 0) {
    // 便データの内容を変えた日。変わると利用者の画面に「航空便データが更新されています」と出る
    source = source.replace(/export const SCHEDULE_DATA_VERSION = "[^"]+"/, `export const SCHEDULE_DATA_VERSION = "${today}"`)
  }
  return source
}

// ---------------------------------------------------------------- 報告(Markdown)
export function buildReport({ periods, plan, today }) {
  const lines = ["## ANAの北海道エリア時刻表の自動確認", ""]
  lines.push(`確認日: ${today}`, "")
  lines.push("| 時刻表の期間 | 発行 |", "|---|---|")
  for (const period of periods) lines.push(`| ${period.from} 〜 ${period.to} | ${period.issued || "不明"} |`)
  lines.push("", `確認した路線: ${plan.checked.join("、") || "なし"}`, "")
  if (plan.changes.length === 0) {
    lines.push("**結果: ANA運航分は公式の時刻表と一致しています。便データの変更はありません。**", "")
  } else {
    lines.push(`**結果: ANA運航分の ${plan.changes.length} 便を公式の時刻表に合わせて更新しました。**`, "")
    for (const change of plan.changes) {
      lines.push(`### ${change.route} ${change.flightNo}`, "", "変更前:", "```ts", ...(change.before.length ? change.before : ["(なし)"]), "```", "変更後:", "```ts", ...change.after, "```", "")
    }
  }
  if (plan.warnings.length > 0) {
    lines.push("### 自動では扱えなかったもの(手動で確認してください)", "", ...plan.warnings.map((warning) => `- ${warning}`), "")
  }
  lines.push(
    "### JAL・HACの運航分は未確認です",
    "",
    "JAL公式サイトは自動取得を拒否し、HACのページはJALの検索フォームに遷移するだけのため、自動では確認できません。公式サイトで確認して、`src/data/flights.ts` を更新してください。",
    "",
    "- [JAL 国内線 運航路線・時刻表](https://www.jal.co.jp/jp/ja/dom/route/time/)",
    "- [HAC 時刻表・発着案内](https://www.info.hac-air.co.jp/route_time/)",
    "",
    "対応期間(`SCHEDULE_VALID_TO`)は、JAL・HACも確認できるまで延ばしていません。"
  )
  return lines.join("\n")
}

// ---------------------------------------------------------------- 取得
async function fetchPeriods(directory, mode) {
  const files = (await readdir(directory)).filter((name) => name.endsWith(mode === "text" ? ".txt" : ".pdf") && periodFromFileName(name))
  const periods = []
  for (const name of files.sort()) {
    const text = mode === "text" ? await readFile(join(directory, name), "utf8") : execFileSync("pdftotext", ["-layout", join(directory, name), "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    periods.push({ ...periodFromFileName(name), routes: parseHokkaidoText(text), issued: issuedDate(text) })
  }
  return periods
}

async function downloadPdfs() {
  const page = await fetch(ANA_PAGE_URL, { headers: { "user-agent": "Mozilla/5.0 flight-request-tool schedule updater" } })
  if (!page.ok) throw new Error(`ANAの時刻表ページを取得できません: ${page.status}`)
  const html = await page.text()
  const links = [...new Set([...html.matchAll(/href="([^"]*timetable_hokkaido_\d{8}_\d{8}\.pdf)"/g)].map((match) => match[1]))]
  if (links.length === 0) throw new Error("ANAの時刻表ページに北海道エリアのPDFが見つかりません(ページの構成が変わった可能性があります)")
  const directory = await mkdtemp(join(tmpdir(), "ana-hokkaido-"))
  for (const link of links) {
    const url = new URL(link, ANA_PAGE_URL).href
    const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 flight-request-tool schedule updater" } })
    if (!response.ok) throw new Error(`PDFを取得できません: ${response.status} ${url}`)
    await writeFile(join(directory, url.split("/").pop()), Buffer.from(await response.arrayBuffer()))
  }
  return directory
}

// ---------------------------------------------------------------- 実行
async function main() {
  const args = process.argv.slice(2)
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null)
  const dryRun = args.includes("--dry-run")
  const reportPath = option("--report")
  const today = todayJst()

  let periods
  if (option("--text-dir")) periods = await fetchPeriods(resolve(option("--text-dir")), "text")
  else if (option("--pdf-dir")) periods = await fetchPeriods(resolve(option("--pdf-dir")), "pdf")
  else periods = await fetchPeriods(await downloadPdfs(), "pdf")

  // すでに終わった期間は対象にしない
  periods = periods.filter((period) => period.to >= today).sort((a, b) => a.from.localeCompare(b.from))
  if (periods.length === 0) throw new Error("今日以降の時刻表期間が見つかりません")

  const parsedCount = periods.reduce((sum, period) => sum + Object.values(period.routes).reduce((inner, flights) => inner + flights.length, 0), 0)
  if (parsedCount < MIN_PARSED_FLIGHTS) {
    throw new Error(`PDFから読み取れた便が ${parsedCount} 件しかありません(PDFの書式が変わった可能性があります)。便データは変更していません。`)
  }

  const flightsPath = resolve(import.meta.dirname, "../src/data/flights.ts")
  const source = await readFile(flightsPath, "utf8")
  const parsedSource = parseFlightsSource(source)
  const plan = planChanges(parsedSource, periods)
  const report = buildReport({ periods, plan, today })

  if (plan.changes.length > 0 && !dryRun) await writeFile(flightsPath, applyChanges(parsedSource, plan.changes, today))
  if (reportPath) await writeFile(resolve(reportPath), `${report}\n`)
  if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, `changed=${plan.changes.length > 0}\n`, { flag: "a" })

  console.log(report)
  console.log(plan.changes.length > 0 ? `\n更新: ${plan.changes.length} 便${dryRun ? "(dry-run のため書き換えていません)" : ""}` : "\n更新なし")
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`エラー: ${error.message}`)
    process.exit(1)
  })
}
