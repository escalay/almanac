/**
 * Prayer times with the adhan package. Where twilight never ends, Fajr and Isha are bounded by a high-latitude rule.
 * Where the sun does not rise or set at all (or adhan's times come out impossible, as they do near the poles), the
 * times of the nearest latitude that has a normal day are used and the result is marked `estimated`.
 */
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, type CalculationParameters } from 'adhan'
import type { GregorianDate } from './hijri.js'

export const METHODS = {
  mwl: { name: 'Muslim World League', parameters: CalculationMethod.MuslimWorldLeague },
  egyptian: { name: 'Egyptian General Authority of Survey', parameters: CalculationMethod.Egyptian },
  karachi: { name: 'University of Islamic Sciences, Karachi', parameters: CalculationMethod.Karachi },
  ummalqura: { name: 'Umm al-Qura University, Makkah', parameters: CalculationMethod.UmmAlQura },
  dubai: { name: 'Dubai', parameters: CalculationMethod.Dubai },
  moonsighting: { name: 'Moonsighting Committee', parameters: CalculationMethod.MoonsightingCommittee },
  isna: { name: 'Islamic Society of North America', parameters: CalculationMethod.NorthAmerica },
  kuwait: { name: 'Kuwait', parameters: CalculationMethod.Kuwait },
  qatar: { name: 'Qatar', parameters: CalculationMethod.Qatar },
  singapore: { name: 'Singapore (MUIS)', parameters: CalculationMethod.Singapore },
  tehran: { name: 'Institute of Geophysics, University of Tehran', parameters: CalculationMethod.Tehran },
  turkey: { name: 'Diyanet, Turkey', parameters: CalculationMethod.Turkey },
} as const satisfies Record<string, { name: string; parameters: () => CalculationParameters }>

export type MethodId = keyof typeof METHODS
export const METHOD_IDS = Object.keys(METHODS) as [MethodId, ...MethodId[]]

export const ASR_RULES = ['standard', 'hanafi'] as const
export type AsrRule = (typeof ASR_RULES)[number]

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export const TIMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export type TimeName = (typeof TIMES)[number]

export type HighLatitudeRuleId = 'middleOfTheNight' | 'seventhOfTheNight'

/** adhan's recommendation (a seventh of the night above 48°), applied to both hemispheres; adhan's own only checks north. */
export const highLatitudeRuleFor = (lat: number): HighLatitudeRuleId => (Math.abs(lat) > 48 ? 'seventhOfTheNight' : 'middleOfTheNight')

const RULES = { middleOfTheNight: HighLatitudeRule.MiddleOfTheNight, seventhOfTheNight: HighLatitudeRule.SeventhOfTheNight } as const

export type DayOfPrayers = {
  /** Epoch seconds, each on a whole minute. */
  times: Record<TimeName, number>
  /** The real sunrise and sunset here, null on a day the sun does not rise or does not set. */
  sun: { rise: number | null; set: number | null }
  highLatitudeRule: HighLatitudeRuleId
  estimated: boolean
}

/** adhan rounds to the minute except where a high-latitude bound sets the time: round all of them. */
const seconds = (date: Date) => Math.round(date.getTime() / 60_000) * 60

/** How far towards the equator each try moves when looking for a latitude with a normal day. */
const LATITUDE_STEP = 0.5

export const prayersOn = ({ lat, lon, date, method, asr }: { lat: number; lon: number; date: GregorianDate; method: MethodId; asr: AsrRule }): DayOfPrayers => {
  const highLatitudeRule = highLatitudeRuleFor(lat)
  // adhan reads the day from the Date's local getters, so build it from local components: the same on any runtime zone
  const day = new Date(date.year, date.month - 1, date.day, 12)
  const parameters = METHODS[method].parameters()
  parameters.madhab = asr === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi
  parameters.highLatitudeRule = RULES[highLatitudeRule]
  const at = (latitude: number) => {
    const calculated = new PrayerTimes(new Coordinates(latitude, lon), day, parameters)
    const times = Object.fromEntries(TIMES.map((name) => [name, seconds(calculated[name])])) as Record<TimeName, number>
    const normal = Number.isFinite(seconds(calculated.sunset)) && TIMES.every((name, index) => Number.isFinite(times[name]) && (index === 0 || times[name] >= times[TIMES[index - 1]!]))
    return { times, normal, sun: { rise: seconds(calculated.sunrise), set: seconds(calculated.sunset) } }
  }
  const real = at(lat)
  if (real.normal) return { times: real.times, sun: real.sun, highLatitudeRule, estimated: false }
  const sun = { rise: Number.isFinite(real.sun.rise) ? real.sun.rise : null, set: Number.isFinite(real.sun.set) ? real.sun.set : null }
  for (let nearer = Math.abs(lat) - LATITUDE_STEP; nearer >= 0; nearer -= LATITUDE_STEP) {
    const borrowed = at(Math.sign(lat) * nearer)
    if (borrowed.normal) return { times: borrowed.times, sun, highLatitudeRule, estimated: true }
  }
  throw new Error(`no prayer times at ${lat},${lon} on ${date.year}-${date.month}-${date.day}`)
}

const shifted = ({ year, month, day }: GregorianDate, days: number): GregorianDate => {
  const moved = new Date(Date.UTC(year, month - 1, day + days))
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() }
}

export const nextDate = (date: GregorianDate) => shifted(date, 1)
export const previousDate = (date: GregorianDate) => shifted(date, -1)
