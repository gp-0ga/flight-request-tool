import { useEffect, useMemo, useState, type ReactNode } from "react"
import { CalendarPlus, Check, Columns2, Copy, ExternalLink, Info, MapPinPlus, Plane, Plus, RefreshCw, TrainFront, X } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { AIRPORTS, airportLabel } from "@/data/airports"
import { isValidGoogleAccount, loadGoogleAccount, saveGoogleAccount, withGoogleAccount } from "@/lib/googleAccount"
import {
  SCHEDULE_DATA_VERSION,
  SCHEDULE_UPDATE_URL,
  SCHEDULE_SOURCE_LINKS,
  SCHEDULE_VALID_TO,
  SCHEDULE_WARNING_DAYS,
  getFlights,
  getFlightsForDate,
  isOutsideSchedule,
  SCHEDULE_VALID_FROM,
  type Flight,
  type Period,
} from "@/data/flights"

type TripType = "roundtrip" | "oneway"

// 比較ページ(/compare/)のiframe内では交通手段の切替ナビを隠す(?embed=1)
const isEmbedded = new URLSearchParams(window.location.search).get("embed") === "1"

type LegState = {
  period: "ALL" | Period
  flightNo: string
}

type BackupLegState = LegState & {
  airport: string
}

const emptyLeg: LegState = { period: "ALL", flightNo: "" }
const defaultOutboundLeg: LegState = { period: "AM", flightNo: "" }
const defaultInboundLeg: LegState = { period: "PM", flightNo: "" }
const dateInputClass =
  "border-input bg-transparent box-border flex h-7 w-full min-w-0 rounded-md border px-2 py-1 text-sm shadow-xs lg:text-[1.09375rem] [&::-webkit-calendar-picker-indicator]:ml-auto [&::-webkit-calendar-picker-indicator]:mr-0"
const secondaryActionButtonClass =
  "h-7 w-[10.625rem] gap-1.5 active:bg-muted lg:w-[12.25rem] lg:text-[0.9375rem]"
const scheduleSeenStorageKey = "flight-request-tool:schedule-data-version"
const scheduleDismissedStorageKey = "flight-request-tool:schedule-notice-dismissed"

function PlanePlusIcon() {
  return (
    <span className="relative inline-flex size-4 shrink-0">
      <Plane className="size-4" />
      <Plus className="bg-background absolute -right-1 -bottom-1 size-2.5 rounded-full stroke-[3]" />
    </span>
  )
}

function todayString(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${d.getFullYear()}-${m}-${day}`
}

function daysUntil(dateStr: string): number {
  const today = new Date(`${todayString()}T00:00:00`)
  const target = new Date(`${dateStr}T00:00:00`)
  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000)
}

function formatDateJp(dateStr: string): string {
  if (!dateStr) return ""
  const d = new Date(`${dateStr}T00:00:00`)
  const days = ["日", "月", "火", "水", "木", "金", "土"]
  return `${d.getMonth() + 1}/${d.getDate()}(${days[d.getDay()]})`
}

function filterFlights(flights: Flight[], period: "ALL" | Period): Flight[] {
  if (period === "ALL") return flights
  return flights.filter((f) => f.period === period)
}

function formatDateLongJp(dateStr: string): string {
  if (!dateStr) return ""
  const [year, month, day] = dateStr.split("-")
  return `${year}年${month}月${day}日`
}

function flightLabel(flights: Flight[], flightNo: string): string {
  const f = flights.find((x) => x.flightNo === flightNo)
  return f ? `${f.flightNo}(${f.dep}→${f.arr})` : ""
}

// 事務担当へ送る依頼文に入れる、便がないときの一文。
// 対応期間外は、利用者向けの案内(画面に表示)を依頼文に混ぜないよう何も入れない。
function noFlightMessage(date: string): string {
  if (isOutsideSchedule(date)) return ""
  return "選択日に運航する対象便が見つかりません。事務担当または航空会社へご確認ください。"
}

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

// date/timeは日本時間(Asia/Tokyo, UTC+9, DSTなし)として解釈しUTCに変換する。
// VTIMEZONEを持たないUTC("Z")形式にすることで、どのカレンダーアプリでも
// 現地表示のタイムゾーン変換に依存せず正しい時刻になる。
function toIcsUtc(date: string, time: string): string {
  const [year, month, day] = date.split("-").map(Number)
  const [hour, minute] = time.split(":").map(Number)
  const d = new Date(Date.UTC(year, month - 1, day, hour - 9, minute, 0))
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}00Z`
}

function nowIcsUtc(): string {
  const d = new Date()
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
}

// RFC5545 3.3.11: バックスラッシュ→改行→カンマ→セミコロンの順でエスケープする
// (先にバックスラッシュを処理しないと、後段で追加した"\"自体を二重エスケープしてしまう)
function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
}

// RFC5545 3.1: コンテンツ行は75オクテット(バイト)を超えたら折り返す。
// 日本語はUTF-8で1文字3バイトになるため、マルチバイト文字の途中で
// 分割しないようバイト列を見ながら継続バイト(10xxxxxx)を避けて切る。
function foldIcsLine(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line

  const decoder = new TextDecoder()
  const chunks: string[] = []
  let start = 0
  let limit = 75
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length)
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) {
      end--
    }
    chunks.push(decoder.decode(bytes.slice(start, end)))
    start = end
    limit = 74 // 継続行は先頭に付与する1オクテットの空白を含めて75にする
  }
  return chunks.join("\r\n ")
}

function generateUid(flightNo: string, date: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${flightNo}-${date.replaceAll("-", "")}-${random}@flight-request-tool`
}

function isIOS(): boolean {
  const ua = navigator.userAgent
  const isAppleTouchDevice = /iPad|iPhone|iPod/.test(ua)
  // iPadOS 13+はUAがMacと同一になるため、タッチ対応で判別する
  const isIPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
  return isAppleTouchDevice || isIPadOS
}

// Googleカレンダーのクイック追加は日本時間のローカル時刻文字列+ctzパラメータを使う
// (UTC変換した.ics用のtoIcsUtcとは別物)
function toCalendarDateTime(date: string, time: string): string {
  return `${date.replaceAll("-", "")}T${time.replace(":", "")}00`
}

function buildGoogleCalendarUrl(event: CalendarEvent, account: string): string {
  const url = new URL("https://calendar.google.com/calendar/render")
  url.searchParams.set("action", "TEMPLATE")
  url.searchParams.set("text", event.summary)
  url.searchParams.set(
    "dates",
    `${toCalendarDateTime(event.date, event.dep)}/${toCalendarDateTime(event.date, event.arr)}`
  )
  url.searchParams.set("location", event.location)
  url.searchParams.set("ctz", "Asia/Tokyo")
  return withGoogleAccount(url.toString(), account)
}

type CalendarEvent = {
  uid: string
  label: string
  summary: string
  location: string
  date: string
  dep: string
  arr: string
}

function buildIcs(events: CalendarEvent[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//flight-request-tool//JP",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ]
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${nowIcsUtc()}`,
      `DTSTART:${toIcsUtc(event.date, event.dep)}`,
      `DTEND:${toIcsUtc(event.date, event.arr)}`,
      `SUMMARY:${escapeIcsText(event.summary)}`,
      `LOCATION:${escapeIcsText(event.location)}`,
      "END:VEVENT"
    )
  }
  lines.push("END:VCALENDAR")
  return lines.map(foldIcsLine).join("\r\n")
}

function LegPicker({
  idPrefix,
  title,
  date,
  origin,
  destination,
  leg,
  onChange,
  beforeControls,
}: {
  idPrefix: string
  title: string
  date: string
  origin: string
  destination: string
  leg: LegState
  onChange: (next: LegState) => void
  beforeControls?: ReactNode
}) {
  const routeFlights = useMemo(
    () => getFlights(origin, destination),
    [origin, destination]
  )
  const outsideSchedule = isOutsideSchedule(date)
  const allFlights = useMemo(
    () => getFlightsForDate(origin, destination, date),
    [origin, destination, date]
  )
  const flights = useMemo(
    () => filterFlights(allFlights, leg.period),
    [allFlights, leg.period]
  )
  const selectedFlight = allFlights.find((flight) => flight.flightNo === leg.flightNo)
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-semibold lg:text-[1.09375rem]">{title}</p>
        <span className="text-muted-foreground text-xs lg:text-[0.9375rem]">
          {formatDateJp(date)} {airportLabel(origin)} → {airportLabel(destination)}
        </span>
      </div>

      {beforeControls}

      {outsideSchedule && (
        <p className="text-muted-foreground flex items-start gap-1.5 text-xs lg:text-[0.9375rem]">
          <Info className="mt-0.5 size-3.5 shrink-0 lg:size-4" />
          <span>
            対応ダイヤ（{formatDateLongJp(SCHEDULE_VALID_FROM)}〜{formatDateLongJp(SCHEDULE_VALID_TO)}）の期間外のため、
            直近のダイヤで暫定表示しています。便・時刻は航空会社の公式サイトでご確認ください。
          </span>
        </p>
      )}

      {routeFlights.length === 0 ? (
        <p className="text-destructive text-sm lg:text-[1.09375rem]">
          該当便が見つかりません。事務担当に直接お問い合わせください。
        </p>
      ) : allFlights.length === 0 ? (
        outsideSchedule ? (
          <p className="text-muted-foreground text-xs lg:text-[0.9375rem]">
            期間外のため便の候補がありません。便を指定せずに依頼文を作成できます。
          </p>
        ) : (
          <p className="text-destructive text-sm lg:text-[1.09375rem]">
            選択日に運航する対象便がありません。航空会社公式サイトでご確認ください。
          </p>
        )
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            {(["ALL", "AM", "PM"] as const).map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                className="lg:text-base"
                variant={leg.period === p ? "default" : "outline"}
                onClick={() => onChange({ ...leg, period: p })}
              >
                {p === "ALL" ? "すべて" : p === "AM" ? "午前" : "午後"}
              </Button>
            ))}
          </div>
          <Select
            value={leg.flightNo}
            onValueChange={(v) => onChange({ ...leg, flightNo: v })}
          >
            <SelectTrigger id={`${idPrefix}-flight`} className="w-full min-w-0 lg:text-[1.09375rem]" size="sm">
              <SelectValue placeholder="便を選択" />
            </SelectTrigger>
            <SelectContent>
              {flights.map((f) => (
                <SelectItem key={f.flightNo} value={f.flightNo}>
                  {f.flightNo} {f.dep}→{f.arr}
                  <Badge variant="secondary" className="ml-2 lg:text-[0.9375rem]">
                    {f.period === "AM" ? "午前" : "午後"}
                  </Badge>
                  {f.operationNote && (
                    <span className="text-muted-foreground ml-2 text-xs">
                      {f.operationNote}
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedFlight?.operationNote && (
            <p className="text-muted-foreground text-xs lg:text-[0.9375rem]">
              {selectedFlight.flightNo}: {selectedFlight.operationNote}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [tripType, setTripType] = useState<TripType>("roundtrip")
  const [departureDate, setDepartureDate] = useState(todayString())
  const [returnDate, setReturnDate] = useState(todayString())
  const [origin, setOrigin] = useState("CTS")
  const [destination, setDestination] = useState("KUH")
  const [outbound, setOutbound] = useState<LegState>(defaultOutboundLeg)
  const [inbound, setInbound] = useState<LegState>(defaultInboundLeg)
  // 往路の予備便は出発空港、復路の予備便は到着空港を本便と別に設定できる。
  const [outboundBackup, setOutboundBackup] = useState<BackupLegState | null>(null)
  const [inboundBackup, setInboundBackup] = useState<BackupLegState | null>(null)
  const [copied, setCopied] = useState(false)
  const [showGoogleCalendarLinks, setShowGoogleCalendarLinks] = useState(false)
  const [googleAccount, setGoogleAccount] = useState(loadGoogleAccount)
  const [seenScheduleVersion, setSeenScheduleVersion] = useState<string | null>(() =>
    localStorage.getItem(scheduleSeenStorageKey)
  )
  const [scheduleNoticeDismissed, setScheduleNoticeDismissed] = useState(
    () => localStorage.getItem(scheduleDismissedStorageKey) === SCHEDULE_DATA_VERSION
  )
  // nullの間は復路の空港を往路から自動で反転させる(目的地→出発地)。
  // 個別に変更されたら独立した値を持ち、往路を変えても連動しなくなる。
  const [inboundAirports, setInboundAirports] = useState<{
    origin: string
    destination: string
  } | null>(null)

  const inboundOrigin = inboundAirports?.origin ?? destination
  const inboundDestination = inboundAirports?.destination ?? origin
  const outboundBackupOrigin = outboundBackup?.airport ?? origin
  const inboundBackupDestination = inboundBackup?.airport ?? inboundDestination
  const daysToScheduleEnd = daysUntil(SCHEDULE_VALID_TO)
  const hasNewScheduleData = seenScheduleVersion !== SCHEDULE_DATA_VERSION
  const isScheduleExpired = daysToScheduleEnd < 0
  const isScheduleExpiringSoon =
    daysToScheduleEnd >= 0 && daysToScheduleEnd <= SCHEDULE_WARNING_DAYS
  const showScheduleNotice =
    hasNewScheduleData || isScheduleExpired || (isScheduleExpiringSoon && !scheduleNoticeDismissed)

  useEffect(() => {
    if (hasNewScheduleData) setScheduleNoticeDismissed(false)
  }, [hasNewScheduleData])

  const markScheduleNoticeChecked = () => {
    localStorage.setItem(scheduleSeenStorageKey, SCHEDULE_DATA_VERSION)
    localStorage.setItem(scheduleDismissedStorageKey, SCHEDULE_DATA_VERSION)
    setSeenScheduleVersion(SCHEDULE_DATA_VERSION)
    setScheduleNoticeDismissed(true)
  }

  const outboundFlights = useMemo(
    () => getFlightsForDate(origin, destination, departureDate),
    [origin, destination, departureDate]
  )
  const inboundFlights = useMemo(
    () => getFlightsForDate(inboundOrigin, inboundDestination, returnDate),
    [inboundOrigin, inboundDestination, returnDate]
  )
  const outboundBackupFlights = useMemo(
    () => getFlightsForDate(outboundBackupOrigin, destination, departureDate),
    [outboundBackupOrigin, destination, departureDate]
  )
  const inboundBackupFlights = useMemo(
    () => getFlightsForDate(inboundOrigin, inboundBackupDestination, returnDate),
    [inboundOrigin, inboundBackupDestination, returnDate]
  )

  const message = useMemo(() => {
    const lines: string[] = []
    lines.push("お疲れ様です。")
    lines.push("以下の航空券の予約をお願いします。")
    lines.push("")

    lines.push(`【${tripType === "roundtrip" ? "往路" : "便"}】`)
    lines.push(
      `${formatDateJp(departureDate)} ${airportLabel(origin)} → ${airportLabel(destination)}`
    )
    if (outboundFlights.length === 0) {
      const noFlight = noFlightMessage(departureDate)
      if (noFlight) lines.push(noFlight)
    } else if (outbound.flightNo) {
      lines.push(flightLabel(outboundFlights, outbound.flightNo))
    }

    if (tripType === "roundtrip") {
      lines.push("")
      lines.push("【復路】")
      lines.push(
        `${formatDateJp(returnDate)} ${airportLabel(inboundOrigin)} → ${airportLabel(inboundDestination)}`
      )
      if (inboundFlights.length === 0) {
        const noFlight = noFlightMessage(returnDate)
        if (noFlight) lines.push(noFlight)
      } else if (inbound.flightNo) {
        lines.push(flightLabel(inboundFlights, inbound.flightNo))
      }
    }

    const backupLines: string[] = []
    if (outboundBackup?.flightNo) {
      backupLines.push("往路:")
      backupLines.push(
        `${formatDateJp(departureDate)} ${airportLabel(outboundBackupOrigin)} → ${airportLabel(destination)}`
      )
      backupLines.push(
        flightLabel(outboundBackupFlights, outboundBackup.flightNo)
      )
    }
    if (tripType === "roundtrip" && inboundBackup?.flightNo) {
      if (backupLines.length > 0) backupLines.push("")
      backupLines.push("復路:")
      backupLines.push(
        `${formatDateJp(returnDate)} ${airportLabel(inboundOrigin)} → ${airportLabel(inboundBackupDestination)}`
      )
      backupLines.push(
        flightLabel(inboundBackupFlights, inboundBackup.flightNo)
      )
    }
    if (backupLines.length > 0) {
      lines.push("")
      lines.push("予備便もあわせて予約をお願いします。")
      lines.push("")
      lines.push("【予備便】")
      lines.push(...backupLines)
    }

    return lines.join("\n")
  }, [
    tripType,
    departureDate,
    returnDate,
    origin,
    destination,
    inboundOrigin,
    inboundDestination,
    outboundBackupOrigin,
    inboundBackupDestination,
    outbound,
    inbound,
    outboundBackup,
    inboundBackup,
    outboundFlights,
    inboundFlights,
    outboundBackupFlights,
    inboundBackupFlights,
  ])

  const calendarEvents = useMemo(() => {
    const events: CalendarEvent[] = []
    const outboundFlight = outboundFlights.find((f) => f.flightNo === outbound.flightNo)
    if (outboundFlight) {
      events.push({
        uid: generateUid(outboundFlight.flightNo, departureDate),
        label: "往路",
        summary: `${outboundFlight.flightNo} ${airportLabel(origin)}→${airportLabel(destination)}`,
        location: airportLabel(origin),
        date: departureDate,
        dep: outboundFlight.dep,
        arr: outboundFlight.arr,
      })
    }
    if (tripType === "roundtrip") {
      const inboundFlight = inboundFlights.find((f) => f.flightNo === inbound.flightNo)
      if (inboundFlight) {
        events.push({
          uid: generateUid(inboundFlight.flightNo, returnDate),
          label: "復路",
          summary: `${inboundFlight.flightNo} ${airportLabel(inboundOrigin)}→${airportLabel(inboundDestination)}`,
          location: airportLabel(inboundOrigin),
          date: returnDate,
          dep: inboundFlight.dep,
          arr: inboundFlight.arr,
        })
      }
    }
    const outboundBackupFlight = outboundBackupFlights.find(
      (f) => f.flightNo === outboundBackup?.flightNo
    )
    if (outboundBackupFlight) {
      events.push({
        uid: generateUid(outboundBackupFlight.flightNo, departureDate),
        label: "往路の予備便",
        summary: `(予備) ${outboundBackupFlight.flightNo} ${airportLabel(outboundBackupOrigin)}→${airportLabel(destination)}`,
        location: airportLabel(outboundBackupOrigin),
        date: departureDate,
        dep: outboundBackupFlight.dep,
        arr: outboundBackupFlight.arr,
      })
    }
    if (tripType === "roundtrip") {
      const inboundBackupFlight = inboundBackupFlights.find(
        (f) => f.flightNo === inboundBackup?.flightNo
      )
      if (inboundBackupFlight) {
        events.push({
          uid: generateUid(inboundBackupFlight.flightNo, returnDate),
          label: "復路の予備便",
          summary: `(予備) ${inboundBackupFlight.flightNo} ${airportLabel(inboundOrigin)}→${airportLabel(inboundBackupDestination)}`,
          location: airportLabel(inboundOrigin),
          date: returnDate,
          dep: inboundBackupFlight.dep,
          arr: inboundBackupFlight.arr,
        })
      }
    }
    return events
  }, [
    tripType,
    departureDate,
    returnDate,
    origin,
    destination,
    inboundOrigin,
    inboundDestination,
    outboundBackupOrigin,
    inboundBackupDestination,
    outbound,
    inbound,
    outboundBackup,
    inboundBackup,
    outboundFlights,
    inboundFlights,
    outboundBackupFlights,
    inboundBackupFlights,
  ])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  // 「カレンダーに登録」はGoogleカレンダーの登録パネルを開閉する。
  // Googleカレンダーは登録先アカウントを指定でき、会社の端末でも使いやすいため全端末で
  // これを基本にする。複数便はタブの自動起動がブロックされやすいので、1便ずつリンクで開く。
  const handleAddToCalendar = () => {
    if (calendarEvents.length === 0) return
    setShowGoogleCalendarLinks((current) => !current)
  }

  // 予備: iPhone/Mac標準のカレンダーなどGoogle以外へ取り込みたい場合の.ics
  const handleDownloadIcs = () => {
    if (calendarEvents.length === 0) return
    const ics = buildIcs(calendarEvents)

    // iOSはBlob+download属性だと「ファイルに保存」に落ちてしまいカレンダー追加画面が
    // 出ない。download属性を付けずBlob URLへlocation.href遷移するとカレンダー追加
    // プレビューが開く(data: URLは確定操作が失敗する端末があった)。
    if (isIOS()) {
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8;method=PUBLISH" })
      const url = URL.createObjectURL(blob)
      window.location.href = url
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      return
    }

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "flight-schedule.ics"
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleGoogleAccountChange = (value: string) => {
    setGoogleAccount(value)
    saveGoogleAccount(value)
  }

  const googleCalendarLinks = calendarEvents.map((event) => ({
    ...event,
    url: buildGoogleCalendarUrl(event, googleAccount),
  }))

  const accountInvalid = googleAccount.trim() !== "" && !isValidGoogleAccount(googleAccount)
  // PC用とモバイル用で2か所に置くため、入力欄のidが重複しないよう接尾辞を受け取る
  const renderCalendarRegistrationLinks = (idSuffix: string) => showGoogleCalendarLinks ? (
    <div className="border-border bg-muted/40 mt-3 rounded-md border p-2 text-xs lg:text-sm">
      <div className="mb-2 space-y-1">
        <Label htmlFor={`google-account-${idSuffix}`} className="text-xs lg:text-sm">
          登録先のGoogleアカウント（メールアドレス）
        </Label>
        <input
          id={`google-account-${idSuffix}`}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="example@gmail.com"
          value={googleAccount}
          onChange={(e) => handleGoogleAccountChange(e.target.value)}
          className="border-input bg-background box-border flex h-7 w-full min-w-0 rounded-md border px-2 py-1 text-sm shadow-xs lg:text-[1.09375rem]"
        />
        <p className={accountInvalid ? "text-destructive" : "text-muted-foreground"}>
          {accountInvalid
            ? "メールアドレスの形式を確認してください。"
            : "この端末のブラウザにだけ保存されます。未入力なら標準のアカウントに登録されます。"}
        </p>
      </div>
      <p className="mb-1.5 text-muted-foreground">Googleカレンダーは1便ずつ登録してください。</p>
      <div className="grid gap-1.5">
        {googleCalendarLinks.map((event) => (
          <a
            key={`${event.label}-${event.summary}-${event.date}-${event.dep}`}
            href={event.url}
            target="_blank"
            rel="noreferrer"
            className="border-border bg-background inline-flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 active:bg-muted"
          >
            <span className="min-w-0 truncate">
              {event.label}：{event.summary}（{event.dep}→{event.arr}）
            </span>
            <ExternalLink className="size-3.5 shrink-0" />
          </a>
        ))}
      </div>
      <button
        type="button"
        className="text-muted-foreground mt-2 underline underline-offset-2"
        onClick={handleDownloadIcs}
      >
        標準のカレンダー用(.ics)で保存
      </button>
    </div>
  ) : null

  const swapAirports = () => {
    setOrigin(destination)
    setDestination(origin)
  }

  const inboundAirportControls = inboundAirports ? (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs lg:text-[0.9375rem]">
          復路の空港
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6"
          onClick={() => setInboundAirports(null)}
          aria-label="復路の個別設定を閉じる"
        >
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <Label
            className="text-xs lg:text-[0.9375rem]"
            htmlFor="inbound-origin-select"
          >
            出発地
          </Label>
          <Select
            value={inboundAirports.origin}
            onValueChange={(value) =>
              setInboundAirports({ ...inboundAirports, origin: value })
            }
          >
            <SelectTrigger
              id="inbound-origin-select"
              className="w-full min-w-0 lg:text-[1.09375rem]"
              size="sm"
            >
              <SelectValue className="truncate" />
            </SelectTrigger>
            <SelectContent>
              {AIRPORTS.map((airport) => (
                <SelectItem key={airport.code} value={airport.code}>
                  {airport.name}({airport.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0 lg:text-base"
          onClick={() =>
            setInboundAirports({
              origin: inboundAirports.destination,
              destination: inboundAirports.origin,
            })
          }
          aria-label="復路の出発地と目的地を入れ替え"
        >
          ⇄
        </Button>
        <div className="min-w-0 flex-1 space-y-1">
          <Label
            className="text-xs lg:text-[0.9375rem]"
            htmlFor="inbound-destination-select"
          >
            目的地
          </Label>
          <Select
            value={inboundAirports.destination}
            onValueChange={(value) =>
              setInboundAirports({ ...inboundAirports, destination: value })
            }
          >
            <SelectTrigger
              id="inbound-destination-select"
              className="w-full min-w-0 lg:text-[1.09375rem]"
              size="sm"
            >
              <SelectValue className="truncate" />
            </SelectTrigger>
            <SelectContent>
              {AIRPORTS.map((airport) => (
                <SelectItem key={airport.code} value={airport.code}>
                  {airport.name}({airport.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  ) : (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={secondaryActionButtonClass}
      onClick={() =>
        setInboundAirports({ origin: destination, destination: origin })
      }
    >
      <MapPinPlus className="size-4" />
      復路の空港を変更
    </Button>
  )

  const actionButtons = (
    <>
      <Button size="sm" className="flex-1 gap-1.5 lg:text-[1.09375rem]" onClick={handleCopy}>
        <Copy />
        {copied ? "コピーしました" : "メッセージをコピー"}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5 active:bg-muted lg:text-[1.09375rem]"
        onClick={handleAddToCalendar}
        disabled={calendarEvents.length === 0}
      >
        <CalendarPlus />
        カレンダーに登録
      </Button>
    </>
  )

  return (
    <div className="bg-background min-h-svh">
      <div className={`mx-auto space-y-3 p-3 pb-20 lg:max-w-[70rem] lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4 lg:space-y-0 lg:pb-3 ${isEmbedded ? "max-w-2xl" : "max-w-md"}`}>
        <header data-align="header" className="text-center lg:col-span-2">
          <h1 className="inline-flex items-center justify-center gap-1.5 text-base font-bold lg:text-xl">
            <Plane className="size-4 lg:size-5" />
            航空券予約依頼メッセージ作成
          </h1>
          {!isEmbedded && (
            <nav
              aria-label="交通手段の切り替え"
              className="bg-muted mx-auto mt-3 grid max-w-sm grid-cols-2 rounded-lg p-1 lg:max-w-lg lg:grid-cols-3"
            >
              <span
                aria-current="page"
                className="bg-background flex h-9 items-center justify-center gap-2 rounded-md text-sm font-semibold shadow-sm lg:text-base"
              >
                <Plane className="size-4" />
                航空券
              </span>
              <a
                href="https://gp-0ga.github.io/train-request-tool/"
                className="text-muted-foreground hover:text-foreground flex h-9 items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors lg:text-base"
              >
                <TrainFront className="size-4" />
                JR特急券
              </a>
              <a
                href="https://gp-0ga.github.io/flight-request-tool/compare/"
                className="text-muted-foreground hover:text-foreground hidden h-9 items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors lg:flex lg:text-base"
              >
                <Columns2 className="size-4" />
                並べて比較
              </a>
            </nav>
          )}
        </header>

        <div data-align="notice" className="border-foreground/20 bg-muted/40 rounded-md border px-3 py-2 text-xs leading-none lg:col-span-2 lg:text-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex shrink-0 items-center gap-1.5">
              <Info className="size-3.5 shrink-0 lg:size-4" />
              <span>
                {hasNewScheduleData
                  ? `便データ確認日：${formatDateLongJp(SCHEDULE_DATA_VERSION)}`
                  : isScheduleExpired
                    ? "対応ダイヤ期間を過ぎています（直近のダイヤで暫定表示）"
                    : isScheduleExpiringSoon
                      ? `対応期限まで残り${daysToScheduleEnd}日`
                      : `対応ダイヤ：〜${formatDateLongJp(SCHEDULE_VALID_TO)}`}
              </span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:flex-1 sm:justify-end">
              {SCHEDULE_SOURCE_LINKS.map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-2"
                >
                  {source.label}
                  <ExternalLink className="size-3" />
                </a>
              ))}
              <a
                href={SCHEDULE_UPDATE_URL}
                target="_blank"
                rel="noreferrer"
                title="GitHubの実行ページが開きます。「Run workflow」を押すと、ANAの最新の時刻表を確認し、変更があるときだけ確認用のPull Requestを作ります。"
                className="border-foreground/30 bg-background text-foreground inline-flex items-center gap-1 rounded border px-1.5 py-1 font-medium active:bg-muted"
              >
                <RefreshCw className="size-3" />
                ダイヤ更新
              </a>
              {showScheduleNotice && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-2"
                  onClick={markScheduleNoticeChecked}
                >
                  <Check className="size-3" />
                  確認済み
                </button>
              )}
            </div>
          </div>
        </div>

        <Card data-align="form" className="gap-3 py-3">
          <CardContent className="space-y-3 px-3">
            <div className="flex gap-2">
              <Button
                type="button"
                className="flex-1 lg:text-base"
                size="sm"
                variant={tripType === "roundtrip" ? "default" : "outline"}
                onClick={() => setTripType("roundtrip")}
              >
                往復
              </Button>
              <Button
                type="button"
                className="flex-1 lg:text-base"
                size="sm"
                variant={tripType === "oneway" ? "default" : "outline"}
                onClick={() => setTripType("oneway")}
              >
                片道
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label htmlFor="dep-date" className="text-xs lg:text-[0.9375rem]">
                  出発日
                </Label>
                <input
                  id="dep-date"
                  type="date"
                  value={departureDate}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  className={dateInputClass}
                />
              </div>
              {tripType === "roundtrip" && (
                <div className="min-w-0 space-y-1">
                  <Label htmlFor="ret-date" className="text-xs lg:text-[0.9375rem]">
                    帰着日
                  </Label>
                  <input
                    id="ret-date"
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className={dateInputClass}
                  />
                </div>
              )}
            </div>

            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs lg:text-[0.9375rem]" htmlFor="origin-select">
                  出発地
                </Label>
                <Select value={origin} onValueChange={setOrigin}>
                  <SelectTrigger
                    id="origin-select"
                    className="w-full min-w-0 lg:text-[1.09375rem]"
                    size="sm"
                  >
                    <SelectValue className="truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    {AIRPORTS.map((a) => (
                      <SelectItem key={a.code} value={a.code}>
                        {a.name}({a.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 lg:text-base"
                onClick={swapAirports}
                aria-label="出発地と目的地を入れ替え"
              >
                ⇄
              </Button>
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs lg:text-[0.9375rem]" htmlFor="destination-select">
                  目的地
                </Label>
                <Select value={destination} onValueChange={setDestination}>
                  <SelectTrigger
                    id="destination-select"
                    className="w-full min-w-0 lg:text-[1.09375rem]"
                    size="sm"
                  >
                    <SelectValue className="truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    {AIRPORTS.map((a) => (
                      <SelectItem key={a.code} value={a.code}>
                        {a.name}({a.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4 border-t pt-3">
              <div className="space-y-3">
                <LegPicker
                  idPrefix="outbound"
                  title="往路"
                  date={departureDate}
                  origin={origin}
                  destination={destination}
                  leg={outbound}
                  onChange={setOutbound}
                />
                {outboundBackup ? (
                  <div className="bg-muted/50 space-y-3 rounded-md border border-dashed border-foreground/25 p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold lg:text-[1.09375rem]">
                        往路の予備便
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setOutboundBackup(null)}
                        aria-label="往路の予備便を削除"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-1">
                      <Label
                        className="text-xs lg:text-[0.9375rem]"
                        htmlFor="outbound-backup-origin-select"
                      >
                        出発地
                      </Label>
                      <Select
                        value={outboundBackup.airport}
                        onValueChange={(airport) =>
                          setOutboundBackup({
                            ...outboundBackup,
                            airport,
                            flightNo: "",
                          })
                        }
                      >
                        <SelectTrigger
                          id="outbound-backup-origin-select"
                          className="w-full min-w-0 lg:text-[1.09375rem]"
                          size="sm"
                        >
                          <SelectValue className="truncate" />
                        </SelectTrigger>
                        <SelectContent>
                          {AIRPORTS.map((a) => (
                            <SelectItem key={a.code} value={a.code}>
                              {a.name}({a.code})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <LegPicker
                      idPrefix="outbound-backup"
                      title="予備便"
                      date={departureDate}
                      origin={outboundBackupOrigin}
                      destination={destination}
                      leg={outboundBackup}
                      onChange={(next) =>
                        setOutboundBackup({ ...outboundBackup, ...next })
                      }
                    />
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={secondaryActionButtonClass}
                    onClick={() =>
                      setOutboundBackup({ ...emptyLeg, airport: origin })
                    }
                  >
                    <PlanePlusIcon />
                    往路の予備便を追加
                  </Button>
                )}
              </div>
              {tripType === "roundtrip" && (
                <div className="space-y-3 border-t pt-3">
                  <LegPicker
                    idPrefix="inbound"
                    title="復路"
                    date={returnDate}
                    origin={inboundOrigin}
                    destination={inboundDestination}
                    leg={inbound}
                    onChange={setInbound}
                    beforeControls={inboundAirportControls}
                  />
                  {inboundBackup ? (
                      <div className="bg-muted/50 space-y-3 rounded-md border border-dashed border-foreground/25 p-3 shadow-sm">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold lg:text-[1.09375rem]">
                            復路の予備便
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6"
                            onClick={() => setInboundBackup(null)}
                            aria-label="復路の予備便を削除"
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>
                        <div className="space-y-1">
                          <Label
                            className="text-xs lg:text-[0.9375rem]"
                            htmlFor="inbound-backup-destination-select"
                          >
                            目的地
                          </Label>
                          <Select
                            value={inboundBackup.airport}
                            onValueChange={(airport) =>
                              setInboundBackup({
                                ...inboundBackup,
                                airport,
                                flightNo: "",
                              })
                            }
                          >
                            <SelectTrigger
                              id="inbound-backup-destination-select"
                              className="w-full min-w-0 lg:text-[1.09375rem]"
                              size="sm"
                            >
                              <SelectValue className="truncate" />
                            </SelectTrigger>
                            <SelectContent>
                              {AIRPORTS.map((a) => (
                                <SelectItem key={a.code} value={a.code}>
                                  {a.name}({a.code})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <LegPicker
                          idPrefix="inbound-backup"
                          title="予備便"
                          date={returnDate}
                          origin={inboundOrigin}
                          destination={inboundBackupDestination}
                          leg={inboundBackup}
                          onChange={(next) =>
                            setInboundBackup({ ...inboundBackup, ...next })
                          }
                        />
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={secondaryActionButtonClass}
                        onClick={() =>
                          setInboundBackup({
                            ...emptyLeg,
                            airport: inboundDestination,
                          })
                        }
                      >
                        <PlanePlusIcon />
                        復路の予備便を追加
                      </Button>
                    )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card data-align="preview" className="flex h-full flex-col gap-2 py-3">
          <CardHeader className="px-3">
            <CardTitle className="text-sm lg:text-[1.09375rem]">メッセージプレビュー</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col px-3">
            <pre className="bg-muted flex-1 whitespace-pre-wrap rounded-md p-2 text-sm lg:text-[1.09375rem]">
              {message}
            </pre>
            <div className="mt-3 hidden gap-2 lg:flex">{actionButtons}</div>
            <div className="hidden lg:block">{renderCalendarRegistrationLinks("desktop")}</div>
          </CardContent>
        </Card>
      </div>

      <div className="bg-background/95 fixed inset-x-0 bottom-0 border-t p-2 backdrop-blur lg:hidden">
        <div className="mx-auto max-w-md">{renderCalendarRegistrationLinks("mobile")}</div>
        <div className="mx-auto flex max-w-md gap-2">{actionButtons}</div>
      </div>
    </div>
  )
}
