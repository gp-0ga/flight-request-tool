import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const flightsPath = resolve(root, "src/data/flights.ts")
const source = await readFile(flightsPath, "utf8")

function readConst(name) {
  const match = source.match(new RegExp(`export const ${name} = "([^"]+)"`))
  if (!match) throw new Error(`${name} が見つかりません`)
  return match[1]
}

function readFlights() {
  const start = source.indexOf("export const FLIGHTS")
  if (start === -1) throw new Error("FLIGHTS が見つかりません")
  const equals = source.indexOf("=", start)
  const end = source.indexOf("function timeToMinutes", equals)
  if (equals === -1 || end === -1) throw new Error("FLIGHTS の範囲を特定できません")
  const objectSource = source.slice(equals + 1, end).trim()
  return Function(`"use strict"; return (${objectSource});`)()
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

const validFrom = readConst("SCHEDULE_VALID_FROM")
const validTo = readConst("SCHEDULE_VALID_TO")
const lastVerified = readConst("SCHEDULE_LAST_VERIFIED")
const dataVersion = readConst("SCHEDULE_DATA_VERSION")
const flights = readFlights()
const errors = []

for (const [label, value] of [
  ["SCHEDULE_VALID_FROM", validFrom],
  ["SCHEDULE_VALID_TO", validTo],
  ["SCHEDULE_LAST_VERIFIED", lastVerified],
  ["SCHEDULE_DATA_VERSION", dataVersion],
]) {
  if (!isDate(value)) errors.push(`${label} は YYYY-MM-DD にしてください: ${value}`)
}
if (validFrom > validTo) errors.push("SCHEDULE_VALID_FROM が SCHEDULE_VALID_TO より後です")
if (lastVerified < validFrom || lastVerified > validTo) {
  errors.push("SCHEDULE_LAST_VERIFIED は対応ダイヤ期間内の日付にしてください")
}

const routes = Object.entries(flights)
if (routes.length === 0) errors.push("FLIGHTS が空です")
for (const [route, routeFlights] of routes) {
  if (!/^[A-Z]{3}-[A-Z]{3}$/.test(route)) errors.push(`${route}: ルートキーは XXX-YYY 形式にしてください`)
  if (!Array.isArray(routeFlights) || routeFlights.length === 0) {
    errors.push(`${route}: 便がありません`)
    continue
  }
  for (const flight of routeFlights) {
    const label = `${route}/${flight.flightNo ?? "(便名なし)"}`
    if (!/^[A-Z0-9]{2}\d{3,4}$/.test(flight.flightNo ?? "")) errors.push(`${label}: 便名形式が不正です`)
    if (!isTime(flight.dep)) errors.push(`${label}: 出発時刻が HH:mm ではありません`)
    if (!isTime(flight.arr)) errors.push(`${label}: 到着時刻が HH:mm ではありません`)
    if (!["AM", "PM"].includes(flight.period)) errors.push(`${label}: period は AM/PM にしてください`)
    if (isTime(flight.dep) && flight.period !== (Number(flight.dep.slice(0, 2)) < 12 ? "AM" : "PM")) {
      errors.push(`${label}: period が出発時刻と一致しません`)
    }
    if (flight.operatingFrom && !isDate(flight.operatingFrom)) {
      errors.push(`${label}: operatingFrom は YYYY-MM-DD にしてください`)
    }
    if (flight.operatingTo && !isDate(flight.operatingTo)) {
      errors.push(`${label}: operatingTo は YYYY-MM-DD にしてください`)
    }
    if (flight.operatingFrom && flight.operatingTo && flight.operatingFrom > flight.operatingTo) {
      errors.push(`${label}: operatingFrom が operatingTo より後です`)
    }
    if (flight.operatingDates?.some((date) => !isDate(date))) {
      errors.push(`${label}: operatingDates は YYYY-MM-DD の配列にしてください`)
    }
    if (flight.operatingWeekdays?.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      errors.push(`${label}: operatingWeekdays は 0〜6 の配列にしてください`)
    }
    if (flight.operatingMonths?.some((month) => !Number.isInteger(month) || month < 1 || month > 12)) {
      errors.push(`${label}: operatingMonths は 1〜12 の配列にしてください`)
    }
    if (flight.nonOperatingDates?.some((date) => !isDate(date))) {
      errors.push(`${label}: nonOperatingDates は YYYY-MM-DD の配列にしてください`)
    }
  }
}

function datesBetween(from, to) {
  const dates = []
  for (let date = new Date(`${from}T00:00:00Z`); date <= new Date(`${to}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + 1)) {
    dates.push(date.toISOString().slice(0, 10))
  }
  return dates
}

function operatesOn(flight, date) {
  if (flight.operatingFrom && date < flight.operatingFrom) return false
  if (flight.operatingTo && date > flight.operatingTo) return false
  if (flight.operatingDates && !flight.operatingDates.includes(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  if (flight.operatingWeekdays && !flight.operatingWeekdays.includes(parsed.getUTCDay())) return false
  if (flight.operatingMonths && !flight.operatingMonths.includes(parsed.getUTCMonth() + 1)) return false
  if (flight.nonOperatingDates?.includes(date)) return false
  return true
}

for (const [route, routeFlights] of routes) {
  for (const date of datesBetween(validFrom, validTo)) {
    const seen = new Set()
    for (const flight of routeFlights.filter((entry) => operatesOn(entry, date))) {
      if (seen.has(flight.flightNo)) errors.push(`${route}/${date}: ${flight.flightNo} の時刻指定が重複しています`)
      seen.add(flight.flightNo)
    }
  }
}

const snapshots = [
  ["OKD-KUH", "2026-09-22", ["JL2761@08:00-08:45", "JL2765@14:10-14:55", "JL2767@16:45-17:30"]],
  ["OKD-KUH", "2026-11-10", ["JL2761@08:00-08:45", "JL2763@12:10-12:55", "JL2765@14:10-14:55", "JL2767@16:45-17:30"]],
  ["OKD-KUH", "2026-11-14", ["JL2761@08:00-08:45", "JL2763@11:40-12:25", "JL2765@14:10-14:55", "JL2767@16:45-17:30"]],
  ["OKD-KUH", "2026-12-10", ["JL2761@07:50-08:35", "JL2765@12:50-13:35", "JL2767@17:45-18:30"]],
  ["OKD-HKD", "2026-09-25", ["JL2741@07:35-08:15", "JL2749@12:45-13:25", "JL2751@14:45-15:25", "JL2755@18:05-18:45", "JL2759@19:20-20:00"]],
  ["OKD-HKD", "2026-12-10", ["JL2741@07:35-08:15", "JL2745@10:10-10:50", "JL3443@11:15-11:55", "JL2749@14:10-14:50", "JL2751@15:30-16:10", "JL3447@16:40-17:20", "JL2755@17:55-18:35"]],
  ["OKD-OIR", "2026-10-10", ["JL2795@11:25-12:15"]],
  ["HKD-OIR", "2026-10-10", []],
  ["CTS-MMB", "2026-12-10", ["JL2713@07:35-08:20", "NH4861@09:30-10:20", "JL2715@12:40-13:25", "NH4865@13:15-14:05", "JL2719@16:50-17:35", "NH4867@18:40-19:30"]],
]

for (const [route, date, expected] of snapshots) {
  const actual = (flights[route] ?? [])
    .filter((entry) => operatesOn(entry, date))
    .sort((a, b) => a.dep.localeCompare(b.dep))
    .map((entry) => `${entry.flightNo}@${entry.dep}-${entry.arr}`)
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(`${route}/${date}: 公式確認スナップショットと不一致です (${actual.join(", ")})`)
  }
}

if (errors.length) {
  throw new Error(`航空便データの検証に失敗しました:\n- ${errors.join("\n- ")}`)
}

const count = routes.reduce((sum, [, routeFlights]) => sum + routeFlights.length, 0)
console.log(`航空便データOK: ${routes.length}区間 / ${count}便 / 確認日 ${lastVerified}`)
