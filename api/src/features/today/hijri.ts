/**
 * The Hijri date of a Gregorian civil date: Umm al-Qura through Intl where the runtime has that calendar, else the
 * tabular (arithmetic, civil epoch) calendar, which can differ from Umm al-Qura by a day. `calendar` says which.
 */

export const HIJRI_MONTHS = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'] as const

export type GregorianDate = { year: number; month: number; day: number }
export type HijriDate = { day: number; month: (typeof HIJRI_MONTHS)[number]; monthNumber: number; year: number; calendar: 'umalqura' | 'tabular' }

let umalqura: Intl.DateTimeFormat | null | undefined

/** Null when the runtime resolves another calendar instead of `islamic-umalqura`. */
const umalquraFormatter = () => {
  if (umalqura !== undefined) return umalqura
  const made = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' })
  umalqura = made.resolvedOptions().calendar === 'islamic-umalqura' ? made : null
  return umalqura
}

export const hasUmalqura = () => umalquraFormatter() !== null

const julianDayNumber = ({ year, month, day }: GregorianDate) => {
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045
}

/** The 30-year arithmetic calendar, civil epoch (Friday 16 July 622 Julian), leap years 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29. */
export const tabularHijri = (date: GregorianDate): HijriDate => {
  let l = julianDayNumber(date) - 1948440 + 10632
  const n = Math.floor((l - 1) / 10631)
  l = l - 10631 * n + 354
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238)
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29
  const month = Math.floor((24 * l) / 709)
  return { day: l - Math.floor((709 * month) / 24), month: HIJRI_MONTHS[month - 1]!, monthNumber: month, year: 30 * n + j - 30, calendar: 'tabular' }
}

export const hijriOf = (date: GregorianDate): HijriDate => {
  const formatter = umalquraFormatter()
  if (!formatter) return tabularHijri(date)
  const parts = Object.fromEntries(formatter.formatToParts(Date.UTC(date.year, date.month - 1, date.day, 12)).map((part) => [part.type, part.value]))
  const month = Number(parts.month)
  return { day: Number(parts.day), month: HIJRI_MONTHS[month - 1]!, monthNumber: month, year: Number(parts.year), calendar: 'umalqura' }
}
