/** IANA zones through Intl: the wall clock at an instant, the UTC offset, and when the offset next changes. */

export type WallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: string }

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatterOf = (tz: string) => {
  const cached = formatters.get(tz)
  if (cached) return cached
  const made = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'long' })
  formatters.set(tz, made)
  return made
}

export const isZone = (tz: string) => {
  try {
    formatterOf(tz)
    return true
  } catch {
    return false
  }
}

export const wallClock = (tz: string, epochSeconds: number): WallClock => {
  const parts = Object.fromEntries(formatterOf(tz).formatToParts(epochSeconds * 1000).map((part) => [part.type, part.value]))
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second), weekday: parts.weekday! }
}

export const utcOffsetMinutes = (tz: string, epochSeconds: number) => {
  const local = wallClock(tz, epochSeconds)
  return Math.round((Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second) / 1000 - epochSeconds) / 60)
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `05:21`, on the zone's wall clock. */
export const clockTime = (tz: string, epochSeconds: number) => {
  const local = wallClock(tz, epochSeconds)
  return `${pad(local.hour)}:${pad(local.minute)}`
}

export const isoDate = ({ year, month, day }: { year: number; month: number; day: number }) => `${year}-${pad(month)}-${pad(day)}`

const DAY = 86_400

/** The first instant within `horizonDays` at which the zone's UTC offset differs, with the offset from then on. */
export const nextOffsetChange = (tz: string, fromSeconds: number, horizonDays = 400) => {
  const current = utcOffsetMinutes(tz, fromSeconds)
  for (let day = 1; day <= horizonDays; day++) {
    if (utcOffsetMinutes(tz, fromSeconds + day * DAY) === current) continue
    let before = fromSeconds + (day - 1) * DAY
    let after = fromSeconds + day * DAY
    while (after - before > 1) {
      const middle = Math.floor((before + after) / 2)
      if (utcOffsetMinutes(tz, middle) === current) before = middle
      else after = middle
    }
    return { at: after, utcOffsetMin: utcOffsetMinutes(tz, after) }
  }
  return null
}
