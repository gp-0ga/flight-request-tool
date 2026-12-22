import assert from "node:assert/strict"
import { test } from "node:test"
import { applyChanges, parseFlightsSource, parseHokkaidoText, planChanges, serializeEntry } from "./update-ana-schedule.mjs"

// 本物のPDF(pdftotext -layout)の書式に合わせた抜粋。2つ目のPDFのようにセクション間に空行がない
const PDF_TEXT = `
 札幌（新千歳）発着                                        2027/02/01~2027/3/27（2026年10月28日現在）
                 札幌（新千歳）→稚内                                                      稚内→札幌（新千歳）
 便名     出発 到着 運航社                備考    便名     出発 到着 運航社                備考
NH4841 10:15 11:15 AKX                                          NH4842 11:45 12:45 AKX
NH4843 15:30 16:30 AKX                                          NH4844 17:05 18:05 AKX
                   札幌（新千歳）→函館                            函館→札幌（新千歳）
 便名     出発 到着 運航社                備考    便名     出発 到着 運航社                備考
NH4853 10:55 11:35 AKX                                          NH4854 12:05 12:45 AKX
NH4857 17:55 18:35 AKX 3/1-4運航。                              NH4858 19:10 19:50 AKX
                   札幌（新千歳）→東京（羽田）                       東京（羽田）→札幌（新千歳）
 便名     出発 到着 運航社                備考    便名     出発 到着 運航社                備考
NH0050 07:30 09:10 ANA                                          NH0051 07:00 08:30 ANA
`

const FLIGHTS_SOURCE = `export const SCHEDULE_DATA_VERSION = "2026-09-22"

export const FLIGHTS: Record<string, Flight[]> = {
  "CTS-HKD": [
    { flightNo: "NH4853", dep: "10:55", arr: "11:35", period: "AM" },
    { flightNo: "JL0001", dep: "09:00", arr: "09:40", period: "AM", operatingWeekdays: [1, 2] },
  ],
  "HKD-CTS": [
    { flightNo: "NH4854", dep: "12:05", arr: "12:45", period: "PM" },
    { flightNo: "NH4858", dep: "19:05", arr: "19:45", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4858", dep: "19:10", arr: "19:50", period: "PM", operatingFrom: "2026-10-25" },
  ],
  "CTS-WKJ": [
    { flightNo: "NH4841", dep: "10:15", arr: "11:15", period: "AM" },
    { flightNo: "NH4843", dep: "15:30", arr: "16:30", period: "PM" },
  ],
  "WKJ-CTS": [
    { flightNo: "NH4842", dep: "11:45", arr: "12:45", period: "AM" },
    { flightNo: "NH4844", dep: "17:05", arr: "18:05", period: "PM" },
  ],
}

function timeToMinutes`

const wkj = (extra = {}) => ({
  "CTS-WKJ": [
    { flightNo: "NH4841", dep: "10:15", arr: "11:15", operator: "AKX", remark: "", ...extra },
    { flightNo: "NH4843", dep: "15:30", arr: "16:30", operator: "AKX", remark: "" },
  ],
  "WKJ-CTS": [
    { flightNo: "NH4842", dep: "11:45", arr: "12:45", operator: "AKX", remark: "" },
    { flightNo: "NH4844", dep: "17:05", arr: "18:05", operator: "AKX", remark: "" },
  ],
})
const hkd = (arrNH4858 = "19:50") => ({
  "CTS-HKD": [{ flightNo: "NH4853", dep: "10:55", arr: "11:35", operator: "AKX", remark: "" }],
  "HKD-CTS": [
    { flightNo: "NH4854", dep: "12:05", arr: "12:45", operator: "AKX", remark: "" },
    { flightNo: "NH4858", dep: "19:10", arr: arrNH4858, operator: "AKX", remark: "" },
  ],
})
const period = (from, to, routes) => ({ from, to, routes, issued: "" })

test("parseHokkaidoText: 左右の列を分け、セクション間に空行がなくても混ざらない", () => {
  const routes = parseHokkaidoText(PDF_TEXT)
  assert.deepEqual(Object.keys(routes).sort(), ["CTS-HKD", "CTS-WKJ", "HKD-CTS", "WKJ-CTS"])
  assert.deepEqual(routes["CTS-WKJ"].map((f) => f.flightNo), ["NH4841", "NH4843"])
  assert.deepEqual(routes["WKJ-CTS"].map((f) => f.flightNo), ["NH4842", "NH4844"])
  assert.deepEqual(routes["CTS-HKD"].map((f) => f.flightNo), ["NH4853", "NH4857"])
  assert.deepEqual(routes["HKD-CTS"].map((f) => f.flightNo), ["NH4854", "NH4858"])
  assert.equal(routes["CTS-HKD"][1].remark, "3/1-4運航。")
  assert.equal(routes["CTS-WKJ"][0].remark, "")
})

test("planChanges: データが公式と一致していれば変更なし", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const plan = planChanges(parsed, [period("2026-10-25", "2027-03-27", { ...wkj(), ...hkd() })])
  assert.equal(plan.changes.length, 0)
  // 変更がなければ、データ更新日もソースも変わらない
  assert.equal(applyChanges(parsed, plan.changes, "2026-12-22"), FLIGHTS_SOURCE)
})

test("planChanges: 到着時刻が変わった便だけを置き換える", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const plan = planChanges(parsed, [period("2026-10-25", "2027-03-27", { ...wkj(), ...hkd("19:55") })])
  assert.equal(plan.changes.length, 1)
  assert.equal(plan.changes[0].route, "HKD-CTS")
  assert.equal(plan.changes[0].flightNo, "NH4858")
  assert.deepEqual(plan.changes[0].append, ['    { flightNo: "NH4858", dep: "19:10", arr: "19:55", period: "PM", operatingFrom: "2026-10-25" },'])
  // 夏ダイヤ(〜10/24)の行は残り、冬ダイヤの旧行だけが消える
  const after = applyChanges(parsed, plan.changes, "2026-12-22")
  assert.match(after, /NH4858", dep: "19:05", arr: "19:45", period: "PM", operatingTo: "2026-10-24"/)
  assert.doesNotMatch(after, /arr: "19:50"/)
  assert.match(after, /arr: "19:55", period: "PM", operatingFrom: "2026-10-25"/)
  // 便データを変えたので、データ更新日(利用者への更新通知のもと)が今日になる
  assert.match(after, /export const SCHEDULE_DATA_VERSION = "2026-12-22"/)
})

test("planChanges: 時刻表の期間が増えて時刻が変わるとき、前の区間を期間の直前で終わらせる", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const changedWkj = wkj()
  changedWkj["CTS-WKJ"][0] = { flightNo: "NH4841", dep: "10:20", arr: "11:20", operator: "AKX", remark: "" }
  const plan = planChanges(parsed, [
    period("2026-10-25", "2027-01-31", { ...wkj(), ...hkd() }),
    period("2027-02-01", "2027-03-27", { ...changedWkj, ...hkd() }),
  ])
  const change = plan.changes.find((item) => item.flightNo === "NH4841")
  assert.ok(change)
  // 通年(期間指定なし)だった旧行は、時刻表の最初の日の前日で終わらせる
  assert.deepEqual(change.replace.map((item) => item.newLine), ['    { flightNo: "NH4841", dep: "10:15", arr: "11:15", period: "AM", operatingTo: "2026-10-24" },'])
  // 変わった期間から新しい時刻を、最後の期間までは終了日なしで追加する
  assert.deepEqual(change.append, [
    '    { flightNo: "NH4841", dep: "10:15", arr: "11:15", period: "AM", operatingFrom: "2026-10-25", operatingTo: "2027-01-31" },',
    '    { flightNo: "NH4841", dep: "10:20", arr: "11:20", period: "AM", operatingFrom: "2027-02-01" },',
  ])
})

test("planChanges: 公式にない便はデータから外し、新しい便は追加する", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const routes = wkj()
  routes["CTS-WKJ"] = routes["CTS-WKJ"].filter((flight) => flight.flightNo !== "NH4843")
  routes["CTS-WKJ"].push({ flightNo: "NH4845", dep: "18:00", arr: "19:00", operator: "AKX", remark: "" })
  const plan = planChanges(parsed, [period("2026-10-25", "2027-03-27", { ...routes, ...hkd() })])
  assert.deepEqual(plan.changes.map((item) => item.flightNo).sort(), ["NH4843", "NH4845"])
  const after = applyChanges(parsed, plan.changes, "2026-12-22")
  assert.doesNotMatch(after, /"NH4843", dep: "15:30", arr: "16:30", period: "PM" \}/)
  assert.match(after, /"NH4845", dep: "18:00", arr: "19:00", period: "PM", operatingFrom: "2026-10-25"/)
})

test("planChanges: 備考のある便・条件付きでデータにある便は自動では触らず警告する", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const routes = hkd()
  routes["CTS-HKD"].push({ flightNo: "NH4857", dep: "17:55", arr: "18:35", operator: "AKX", remark: "3/1-4運航。" })
  const plan = planChanges(parsed, [period("2026-10-25", "2027-03-27", { ...wkj(), ...routes })])
  assert.equal(plan.changes.length, 0)
  assert.ok(plan.warnings.some((warning) => warning.includes("NH4857") && warning.includes("備考")))

  // JAL(JL)の便は、条件付きでも対象外(NH便だけを扱う)
  assert.ok(!plan.warnings.some((warning) => warning.includes("JL0001")))
})

test("applyChanges: 反映したあとにもう一度照合すると変更が出ない(冪等)", () => {
  const parsed = parseFlightsSource(FLIGHTS_SOURCE)
  const periods = [
    period("2026-10-25", "2027-01-31", { ...wkj(), ...hkd() }),
    period("2027-02-01", "2027-03-27", { ...wkj(), ...hkd("19:55") }),
  ]
  const plan = planChanges(parsed, periods)
  assert.ok(plan.changes.length > 0)
  const after = applyChanges(parsed, plan.changes, "2026-12-22")
  const again = planChanges(parseFlightsSource(after), periods)
  assert.equal(again.changes.length, 0)
  // JAL便の行は変わらない
  assert.match(after, /JL0001", dep: "09:00", arr: "09:40", period: "AM", operatingWeekdays: \[1, 2\]/)
})

test("serializeEntry: 既存の行と同じ書式で出力する", () => {
  assert.equal(
    serializeEntry({ flightNo: "NH4858", dep: "19:10", arr: "19:50", period: "PM", operatingFrom: "2026-10-25", operationNote: "メモ" }),
    '    { flightNo: "NH4858", dep: "19:10", arr: "19:50", period: "PM", operatingFrom: "2026-10-25", operationNote: "メモ" },'
  )
})
