export type Period = "AM" | "PM"

export type Flight = {
  flightNo: string
  dep: string
  arr: string
  period: Period
  operatingFrom?: string
  operatingTo?: string
  operatingDates?: string[]
  operatingWeekdays?: number[]
  operatingMonths?: number[]
  nonOperatingDates?: string[]
  operationNote?: string
}

export const SCHEDULE_LAST_VERIFIED = "2026-09-22"
export const SCHEDULE_VALID_FROM = "2026-09-01"
export const SCHEDULE_VALID_TO = "2027-01-04"
export const SCHEDULE_DATA_VERSION = "2026-09-22"
export const SCHEDULE_WARNING_DAYS = 14
// 「ダイヤ更新」ボタンの移動先(GitHub Actionsの実行ページ)。ここで「Run workflow」を押すと、
// ANA公式の時刻表を確認し、変更があるときだけ確認用のPull Requestが作られる。
export const SCHEDULE_UPDATE_URL =
  "https://github.com/gp-0ga/flight-request-tool/actions/workflows/update-flight-schedule.yml"
export const SCHEDULE_SOURCE_LINKS = [
  {
    label: "ANA 北海道内路線時刻表",
    url: "https://www.ana.co.jp/ja/jp/guide/plan/airinfo/dom-timetable/",
  },
  {
    label: "JAL 国内線 運航路線・時刻表",
    url: "https://www.jal.co.jp/jp/ja/dom/route/time/",
  },
  {
    label: "HAC 時刻表・発着案内",
    url: "https://www.info.hac-air.co.jp/route_time/",
  },
] as const

// ANA公式PDF（夏・冬ダイヤ）と、HACから遷移するJAL国内線時刻表で確認。
// 同じ便名でも期間によって時刻が変わる場合は、運航期間が重ならない別要素にする。
export const FLIGHTS: Record<string, Flight[]> = {
  "CTS-HKD": [
    { flightNo: "NH4853", dep: "10:55", arr: "11:35", period: "AM" },
    { flightNo: "NH4857", dep: "17:55", arr: "18:35", period: "PM" },
  ],
  "HKD-CTS": [
    { flightNo: "NH4854", dep: "12:05", arr: "12:45", period: "PM" },
    { flightNo: "NH4858", dep: "19:05", arr: "19:45", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4858", dep: "19:10", arr: "19:50", period: "PM", operatingFrom: "2026-10-25" },
  ],
  "OKD-HKD": [
    { flightNo: "JL2741", dep: "07:35", arr: "08:15", period: "AM" },
    { flightNo: "JL2743", dep: "08:20", arr: "09:00", period: "AM", operatingTo: "2026-10-24", operatingWeekdays: [1, 2, 3, 4], nonOperatingDates: ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-10-12"] },
    { flightNo: "JL2743", dep: "08:25", arr: "09:05", period: "AM", operatingDates: ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-07", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-14", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-21", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-28", "2026-11-30"] },
    { flightNo: "JL2745", dep: "10:35", arr: "11:15", period: "AM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4, 6], nonOperatingDates: ["2026-10-10", "2026-10-12"] },
    { flightNo: "JL2745", dep: "10:10", arr: "10:50", period: "AM", operatingFrom: "2026-12-01" },
    { flightNo: "JL3443", dep: "11:15", arr: "11:55", period: "AM", operatingDates: ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2027-01-04"] },
    { flightNo: "JL2749", dep: "12:45", arr: "13:25", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2749", dep: "14:25", arr: "15:05", period: "PM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2749", dep: "14:10", arr: "14:50", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2751", dep: "14:45", arr: "15:25", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-03", "2026-10-24", "2026-10-31", "2026-11-07"] },
    { flightNo: "JL2751", dep: "15:20", arr: "16:00", period: "PM", operatingDates: ["2026-10-03", "2026-10-24"] },
    { flightNo: "JL2751", dep: "15:40", arr: "16:20", period: "PM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2751", dep: "15:30", arr: "16:10", period: "PM", operatingFrom: "2026-12-01", operatingTo: "2026-12-24" },
    { flightNo: "JL3447", dep: "16:40", arr: "17:20", period: "PM", operatingFrom: "2026-12-03", operatingTo: "2026-12-24", operatingWeekdays: [0, 4, 5] },
    { flightNo: "JL2755", dep: "18:05", arr: "18:45", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2755", dep: "17:55", arr: "18:35", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2759", dep: "19:20", arr: "20:00", period: "PM", operatingTo: "2026-11-29", operatingWeekdays: [0, 1, 2, 3, 4, 5] },
  ],
  "HKD-OKD": [
    { flightNo: "JL2740", dep: "07:50", arr: "08:30", period: "AM", operatingTo: "2026-10-24", operatingWeekdays: [1, 2, 3, 4, 5, 6] },
    { flightNo: "JL2740", dep: "07:50", arr: "08:30", period: "AM", operatingDates: ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-02", "2026-11-07", "2026-11-13", "2026-11-14", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-30"] },
    { flightNo: "JL2742", dep: "08:45", arr: "09:25", period: "AM" },
    { flightNo: "JL2744", dep: "09:30", arr: "10:10", period: "AM", operatingTo: "2026-10-24", operatingWeekdays: [1, 2, 3, 4], nonOperatingDates: ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-10-12"] },
    { flightNo: "JL2744", dep: "09:35", arr: "10:15", period: "AM", operatingDates: ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-07", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-14", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-21", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-28", "2026-11-30"] },
    { flightNo: "JL3442", dep: "11:00", arr: "11:40", period: "AM", operatingDates: ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"] },
    { flightNo: "JL3442", dep: "10:40", arr: "11:20", period: "AM", operatingDates: ["2026-11-06", "2026-11-08"] },
    { flightNo: "JL3444", dep: "12:30", arr: "13:10", period: "PM", operatingDates: ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2027-01-04"] },
    { flightNo: "JL2748", dep: "13:45", arr: "14:25", period: "PM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4, 6], nonOperatingDates: ["2026-10-10", "2026-10-12"] },
    { flightNo: "JL2748", dep: "13:20", arr: "14:00", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2750", dep: "14:00", arr: "14:40", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2750", dep: "15:40", arr: "16:20", period: "PM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2750", dep: "15:25", arr: "16:05", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2752", dep: "15:55", arr: "16:35", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-03", "2026-10-24", "2026-10-31", "2026-11-07"] },
    { flightNo: "JL2752", dep: "16:30", arr: "17:10", period: "PM", operatingDates: ["2026-10-03", "2026-10-24"] },
    { flightNo: "JL2752", dep: "16:50", arr: "17:30", period: "PM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2752", dep: "16:40", arr: "17:20", period: "PM", operatingFrom: "2026-12-01", operatingTo: "2026-12-24" },
    { flightNo: "JL3448", dep: "17:55", arr: "18:35", period: "PM", operatingFrom: "2026-12-03", operatingTo: "2026-12-24", operatingWeekdays: [0, 4, 5] },
    { flightNo: "JL2756", dep: "19:15", arr: "19:55", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2756", dep: "19:05", arr: "19:45", period: "PM", operatingFrom: "2026-12-01" },
  ],

  "CTS-KUH": [
    { flightNo: "NH4871", dep: "07:40", arr: "08:25", period: "AM" },
    { flightNo: "NH4873", dep: "13:20", arr: "14:05", period: "PM" },
    { flightNo: "NH4875", dep: "15:55", arr: "16:40", period: "PM" },
  ],
  "KUH-CTS": [
    { flightNo: "NH4872", dep: "08:55", arr: "09:40", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "NH4872", dep: "08:55", arr: "09:45", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4874", dep: "14:35", arr: "15:20", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4874", dep: "14:35", arr: "15:25", period: "PM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4876", dep: "17:10", arr: "17:55", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4876", dep: "17:10", arr: "18:00", period: "PM", operatingFrom: "2026-10-25" },
  ],
  "OKD-KUH": [
    { flightNo: "JL2761", dep: "08:00", arr: "08:45", period: "AM", operatingTo: "2026-11-30" },
    { flightNo: "JL2761", dep: "07:50", arr: "08:35", period: "AM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2763", dep: "11:40", arr: "12:25", period: "AM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4], nonOperatingDates: ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-10-12", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"], operationNote: "月〜木の特定日に運航" },
    { flightNo: "JL2763", dep: "11:40", arr: "12:25", period: "AM", operatingDates: ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"], operationNote: "指定日運航" },
    { flightNo: "JL2763", dep: "12:10", arr: "12:55", period: "PM", operatingDates: ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"], operationNote: "期間限定運航" },
    { flightNo: "JL2765", dep: "14:10", arr: "14:55", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2765", dep: "12:50", arr: "13:35", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2767", dep: "16:45", arr: "17:30", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2767", dep: "17:45", arr: "18:30", period: "PM", operatingFrom: "2026-12-01" },
  ],
  "KUH-OKD": [
    { flightNo: "JL2762", dep: "09:15", arr: "10:05", period: "AM", operatingTo: "2026-11-30" },
    { flightNo: "JL2762", dep: "09:05", arr: "09:55", period: "AM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2764", dep: "12:55", arr: "13:45", period: "PM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4], nonOperatingDates: ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-10-12", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"], operationNote: "月〜木の特定日に運航" },
    { flightNo: "JL2764", dep: "12:55", arr: "13:45", period: "PM", operatingDates: ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"], operationNote: "指定日運航" },
    { flightNo: "JL2764", dep: "13:25", arr: "14:15", period: "PM", operatingDates: ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"], operationNote: "期間限定運航" },
    { flightNo: "JL2766", dep: "15:25", arr: "16:15", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2766", dep: "14:05", arr: "14:55", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2768", dep: "18:00", arr: "18:50", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2768", dep: "19:00", arr: "19:50", period: "PM", operatingFrom: "2026-12-01" },
  ],

  "CTS-WKJ": [
    { flightNo: "NH4841", dep: "10:15", arr: "11:10", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "NH4841", dep: "10:15", arr: "11:15", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4843", dep: "15:30", arr: "16:25", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4843", dep: "15:30", arr: "16:30", period: "PM", operatingFrom: "2026-10-25" },
  ],
  "WKJ-CTS": [
    { flightNo: "NH4842", dep: "11:45", arr: "12:40", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "NH4842", dep: "11:45", arr: "12:45", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4844", dep: "17:00", arr: "17:55", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4844", dep: "17:05", arr: "18:05", period: "PM", operatingFrom: "2026-10-25" },
  ],

  "CTS-MMB": [
    { flightNo: "JL2713", dep: "07:40", arr: "08:25", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "JL2713", dep: "07:35", arr: "08:20", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4861", dep: "09:30", arr: "10:15", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "NH4861", dep: "09:30", arr: "10:20", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "JL2715", dep: "12:30", arr: "13:15", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "JL2715", dep: "12:45", arr: "13:30", period: "PM", operatingFrom: "2026-10-25", operatingTo: "2026-11-30" },
    { flightNo: "JL2715", dep: "12:40", arr: "13:25", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "NH4865", dep: "13:20", arr: "14:05", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "NH4865", dep: "13:15", arr: "14:05", period: "PM", operatingFrom: "2026-10-25" },
    { flightNo: "JL2719", dep: "16:10", arr: "16:50", period: "PM", operatingTo: "2026-09-30" },
    { flightNo: "JL2719", dep: "16:10", arr: "16:55", period: "PM", operatingFrom: "2026-10-01", operatingTo: "2026-10-24" },
    { flightNo: "JL2719", dep: "16:45", arr: "17:30", period: "PM", operatingFrom: "2026-10-25", operatingTo: "2026-11-30" },
    { flightNo: "JL2719", dep: "16:50", arr: "17:35", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "NH4867", dep: "18:40", arr: "19:30", period: "PM" },
  ],
  "MMB-CTS": [
    { flightNo: "JL2710", dep: "08:55", arr: "09:40", period: "AM", operatingTo: "2026-11-30" },
    { flightNo: "JL2710", dep: "08:50", arr: "09:40", period: "AM", operatingFrom: "2026-12-01" },
    { flightNo: "NH4862", dep: "10:50", arr: "11:40", period: "AM", operatingTo: "2026-10-24" },
    { flightNo: "NH4862", dep: "10:50", arr: "11:45", period: "AM", operatingFrom: "2026-10-25" },
    { flightNo: "JL2714", dep: "13:55", arr: "14:45", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "JL2714", dep: "14:00", arr: "14:50", period: "PM", operatingFrom: "2026-10-25" },
    { flightNo: "NH4866", dep: "14:35", arr: "15:25", period: "PM" },
    { flightNo: "JL2718", dep: "17:25", arr: "18:10", period: "PM", operatingTo: "2026-10-24" },
    { flightNo: "JL2718", dep: "18:00", arr: "18:45", period: "PM", operatingFrom: "2026-10-25", operatingTo: "2026-11-30" },
    { flightNo: "JL2718", dep: "18:05", arr: "18:55", period: "PM", operatingFrom: "2026-12-01" },
    { flightNo: "NH4868", dep: "20:00", arr: "20:50", period: "PM" },
  ],
  "OKD-MMB": [
    { flightNo: "JL2721", dep: "09:05", arr: "09:50", period: "AM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-31", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"] },
    { flightNo: "JL2721", dep: "10:00", arr: "10:45", period: "AM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2721", dep: "08:35", arr: "09:20", period: "AM", operatingFrom: "2026-12-01" },
    { flightNo: "JL2727", dep: "17:55", arr: "18:40", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-09-05", "2026-09-12", "2026-09-20", "2026-09-26", "2026-10-03", "2026-10-11", "2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"] },
    { flightNo: "JL2727", dep: "17:30", arr: "18:15", period: "PM", operatingFrom: "2026-12-01" },
  ],
  "MMB-OKD": [
    { flightNo: "JL2722", dep: "10:20", arr: "11:10", period: "AM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-10-03", "2026-10-24", "2026-10-31", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"] },
    { flightNo: "JL2722", dep: "11:40", arr: "12:30", period: "AM", operatingDates: ["2026-10-03", "2026-10-24"] },
    { flightNo: "JL2722", dep: "11:15", arr: "12:05", period: "AM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2722", dep: "09:50", arr: "10:40", period: "AM", operatingFrom: "2026-12-01", nonOperatingDates: ["2026-12-05"] },
    { flightNo: "JL2722", dep: "11:10", arr: "12:00", period: "AM", operatingDates: ["2026-12-05"] },
    { flightNo: "JL2728", dep: "19:10", arr: "20:00", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-09-05", "2026-09-12", "2026-09-20", "2026-09-26", "2026-10-03", "2026-10-11", "2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"] },
    { flightNo: "JL2728", dep: "18:45", arr: "19:35", period: "PM", operatingFrom: "2026-12-01" },
  ],

  "CTS-RIS": [
    { flightNo: "NH4929", dep: "12:30", arr: "13:25", period: "PM", operatingTo: "2026-09-30", operationNote: "9月30日までの季節運航" },
  ],
  "RIS-CTS": [
    { flightNo: "NH4930", dep: "14:05", arr: "14:55", period: "PM", operatingTo: "2026-09-30", operationNote: "9月30日までの季節運航" },
  ],
  "OKD-RIS": [
    { flightNo: "JL2783", dep: "07:50", arr: "08:45", period: "AM", operatingTo: "2026-10-24", nonOperatingDates: ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22"] },
    { flightNo: "JL2783", dep: "08:25", arr: "09:20", period: "AM", operatingFrom: "2026-10-25", operatingTo: "2026-11-29", operatingWeekdays: [0, 5] },
    { flightNo: "JL2787", dep: "15:00", arr: "15:55", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2787", dep: "14:40", arr: "15:35", period: "PM", operatingFrom: "2026-12-01" },
  ],
  "RIS-OKD": [
    { flightNo: "JL2784", dep: "09:15", arr: "10:05", period: "AM", operatingTo: "2026-10-24", nonOperatingDates: ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22"] },
    { flightNo: "JL2784", dep: "09:50", arr: "10:40", period: "AM", operatingFrom: "2026-10-25", operatingTo: "2026-11-29", operatingWeekdays: [0, 5] },
    { flightNo: "JL2788", dep: "16:25", arr: "17:15", period: "PM", operatingTo: "2026-11-30" },
    { flightNo: "JL2788", dep: "16:05", arr: "16:55", period: "PM", operatingFrom: "2026-12-01" },
  ],

  "OKD-SHB": [
    { flightNo: "JL2731", dep: "09:55", arr: "10:45", period: "AM", nonOperatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2731", dep: "09:05", arr: "09:55", period: "AM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2737", dep: "15:10", arr: "16:00", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-09-05", "2026-09-12", "2026-09-20", "2026-09-26", "2026-10-03", "2026-10-11", "2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07", "2026-11-14", "2026-11-28"] },
    { flightNo: "JL2737", dep: "14:55", arr: "15:45", period: "PM", operatingFrom: "2026-12-01", nonOperatingDates: ["2026-12-05", "2026-12-12", "2026-12-19"] },
  ],
  "SHB-OKD": [
    { flightNo: "JL2732", dep: "11:15", arr: "12:10", period: "AM", nonOperatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2732", dep: "12:20", arr: "13:15", period: "PM", operatingDates: ["2026-10-31", "2026-11-07"] },
    { flightNo: "JL2738", dep: "16:30", arr: "17:25", period: "PM", operatingTo: "2026-11-30", nonOperatingDates: ["2026-09-05", "2026-09-12", "2026-09-20", "2026-09-26", "2026-10-03", "2026-10-11", "2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07", "2026-11-14", "2026-11-28"] },
    { flightNo: "JL2738", dep: "16:15", arr: "17:10", period: "PM", operatingFrom: "2026-12-01", nonOperatingDates: ["2026-12-05", "2026-12-12", "2026-12-19"] },
  ],

  "OKD-OIR": [
    { flightNo: "JL2795", dep: "11:25", arr: "12:15", period: "AM", operatingTo: "2026-11-29", operatingWeekdays: [0, 5], operationNote: "金・日のみ運航" },
    { flightNo: "JL2795", dep: "11:25", arr: "12:15", period: "AM", operatingDates: ["2026-10-10", "2026-10-12"], operationNote: "指定日運航" },
  ],
  "OIR-OKD": [
    { flightNo: "JL2796", dep: "12:45", arr: "13:35", period: "PM", operatingTo: "2026-11-29", operatingWeekdays: [0, 5], operationNote: "金・日のみ運航" },
    { flightNo: "JL2796", dep: "12:45", arr: "13:35", period: "PM", operatingDates: ["2026-10-10", "2026-10-12"], operationNote: "指定日運航" },
  ],
  "HKD-OIR": [
    { flightNo: "JL2791", dep: "11:45", arr: "12:15", period: "AM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4, 6], nonOperatingDates: ["2026-10-10", "2026-10-12"], operationNote: "金・日を除き運航" },
    { flightNo: "JL2791", dep: "11:20", arr: "11:50", period: "AM", operatingFrom: "2026-12-01" },
  ],
  "OIR-HKD": [
    { flightNo: "JL2792", dep: "12:45", arr: "13:15", period: "PM", operatingTo: "2026-11-30", operatingWeekdays: [1, 2, 3, 4, 6], nonOperatingDates: ["2026-10-10", "2026-10-12"], operationNote: "金・日を除き運航" },
    { flightNo: "JL2792", dep: "12:20", arr: "12:50", period: "PM", operatingFrom: "2026-12-01" },
  ],
}

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number)
  return hours * 60 + minutes
}

export function getFlights(origin: string, destination: string): Flight[] {
  const flights = FLIGHTS[`${origin}-${destination}`] ?? []
  return [...flights].sort((a, b) => timeToMinutes(a.dep) - timeToMinutes(b.dep))
}

export type ScheduleDateStatus = "supported" | "before" | "after" | "invalid"

export function getScheduleDateStatus(date: string): ScheduleDateStatus {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "invalid"
  if (date < SCHEDULE_VALID_FROM) return "before"
  if (date > SCHEDULE_VALID_TO) return "after"
  return "supported"
}

function isFlightOperatingOnDate(flight: Flight, date: string): boolean {
  if (getScheduleDateStatus(date) !== "supported") return false
  if (flight.operatingFrom && date < flight.operatingFrom) return false
  if (flight.operatingTo && date > flight.operatingTo) return false
  if (flight.operatingDates && !flight.operatingDates.includes(date)) return false

  const parsedDate = new Date(`${date}T00:00:00`)
  if (flight.operatingWeekdays && !flight.operatingWeekdays.includes(parsedDate.getDay())) {
    return false
  }
  if (flight.operatingMonths && !flight.operatingMonths.includes(parsedDate.getMonth() + 1)) {
    return false
  }
  if (flight.nonOperatingDates?.includes(date)) return false
  return true
}

// 対応期間外の日付に対する暫定の判定。
// 期間の端(後ろなら期限なし、前なら開始なし)で有効だったダイヤを、曜日・月の条件だけ
// 引き継いで当てはめる。期限や運航日の指定がある便は期間外では確実でないため除く。
function isFlightOperatingProvisionally(flight: Flight, date: string): boolean {
  const status = getScheduleDateStatus(date)
  if (status === "after") {
    if (flight.operatingTo || flight.operatingDates) return false
  } else if (status === "before") {
    if (flight.operatingFrom || flight.operatingDates) return false
  } else {
    return false
  }

  const parsedDate = new Date(`${date}T00:00:00`)
  if (flight.operatingWeekdays && !flight.operatingWeekdays.includes(parsedDate.getDay())) {
    return false
  }
  if (flight.operatingMonths && !flight.operatingMonths.includes(parsedDate.getMonth() + 1)) {
    return false
  }
  return true
}

// 対応期間外(before/after)の日付かどうか。この場合の便は暫定表示になる
export function isOutsideSchedule(date: string): boolean {
  const status = getScheduleDateStatus(date)
  return status === "before" || status === "after"
}

export function getFlightsForDate(
  origin: string,
  destination: string,
  date: string
): Flight[] {
  const flights = getFlights(origin, destination)
  if (isOutsideSchedule(date)) {
    return flights.filter((flight) => isFlightOperatingProvisionally(flight, date))
  }
  return flights.filter((flight) => isFlightOperatingOnDate(flight, date))
}
