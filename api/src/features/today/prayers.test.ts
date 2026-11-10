import { describe, expect, it } from 'vitest'
import { METHOD_IDS, prayersOn, TIMES, type DayOfPrayers } from './prayers.js'
import { clockTime } from './zone.js'

const BERLIN = { lat: 52.52, lon: 13.405 }
const TROMSO = { lat: 69.65, lon: 18.96 }
const MWL = { method: 'mwl', asr: 'standard' } as const

const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
const clocks = (day: DayOfPrayers, tz: string) => Object.fromEntries(TIMES.map((name) => [name, clockTime(tz, day.times[name])]))
const ordered = (day: DayOfPrayers) => TIMES.every((name, index) => index === 0 || day.times[name] >= day.times[TIMES[index - 1]!])

describe('prayer times', () => {
  it('match the published Berlin times for 10 November 2026 within two minutes', () => {
    const day = prayersOn({ ...BERLIN, ...MWL, date: { year: 2026, month: 11, day: 10 } })
    const expected = { fajr: '05:21', sunrise: '07:19', dhuhr: '11:50', asr: '13:57', maghrib: '16:21', isha: '18:13' }
    const got = clocks(day, 'Europe/Berlin')
    for (const name of TIMES) expect(Math.abs(minutesOf(got[name]!) - minutesOf(expected[name])), `${name} ${got[name]}`).toBeLessThanOrEqual(2)
    expect(day).toMatchObject({ estimated: false, highLatitudeRule: 'seventhOfTheNight' })
    expect(clockTime('Europe/Berlin', day.sun.set!)).toBe(got.maghrib)
  })

  it('answers in Berlin on 21 June, when twilight never reaches 18°', () => {
    const day = prayersOn({ ...BERLIN, ...MWL, date: { year: 2026, month: 6, day: 21 } })
    expect(TIMES.every((name) => Number.isFinite(day.times[name]))).toBe(true)
    expect(ordered(day)).toBe(true)
    expect(day.estimated).toBe(false)
    // A seventh of the night before sunrise and after sunset
    expect(clocks(day, 'Europe/Berlin')).toMatchObject({ fajr: '03:42', sunrise: '04:43', maghrib: '21:33', isha: '22:35' })
  })

  it('estimates from the nearest latitude in Tromsø when the sun does not set (June) or rise (December)', () => {
    for (const month of [6, 12]) {
      const day = prayersOn({ ...TROMSO, ...MWL, date: { year: 2026, month, day: 21 } })
      expect(day.estimated, `month ${month}`).toBe(true)
      expect(day.sun).toEqual({ rise: null, set: null })
      expect(TIMES.every((name) => Number.isFinite(day.times[name]))).toBe(true)
      expect(ordered(day)).toBe(true)
    }
    // In March Tromsø has a day and a night again
    expect(prayersOn({ ...TROMSO, ...MWL, date: { year: 2026, month: 3, day: 21 } })).toMatchObject({ estimated: false, sun: { rise: expect.any(Number), set: expect.any(Number) } })
  })

  it('answers finite, ordered times at every latitude, month and method', () => {
    for (const lat of [-90, -78, -66, -50, -34, 0, 21, 48, 59, 66, 71, 80, 90])
      for (let month = 1; month <= 12; month++)
        for (const method of METHOD_IDS) {
          const day = prayersOn({ lat, lon: 20, method, asr: 'standard', date: { year: 2026, month, day: 21 } })
          expect(TIMES.every((name) => Number.isFinite(day.times[name])) && ordered(day), `${lat} ${month} ${method}`).toBe(true)
        }
  })

  it('lands every time on a whole minute, also where the high-latitude bound sets Fajr and Isha', () => {
    const day = prayersOn({ ...TROMSO, ...MWL, date: { year: 2026, month: 11, day: 10 } })
    expect(day.estimated).toBe(false)
    expect(TIMES.map((name) => day.times[name] % 60)).toEqual([0, 0, 0, 0, 0, 0])
  })

  it('applies the high-latitude rule to both hemispheres', () => {
    expect(prayersOn({ lat: -54.8, lon: -68.3, ...MWL, date: { year: 2026, month: 12, day: 21 } }).highLatitudeRule).toBe('seventhOfTheNight')
    expect(prayersOn({ lat: 30.04, lon: 31.24, ...MWL, date: { year: 2026, month: 12, day: 21 } }).highLatitudeRule).toBe('middleOfTheNight')
  })

  it('puts Hanafi Asr later and leaves the rest alone', () => {
    const date = { year: 2026, month: 11, day: 10 }
    const standard = prayersOn({ ...BERLIN, ...MWL, date })
    const hanafi = prayersOn({ ...BERLIN, method: 'mwl', asr: 'hanafi', date })
    expect(hanafi.times.asr).toBeGreaterThan(standard.times.asr)
    expect({ ...hanafi.times, asr: 0 }).toEqual({ ...standard.times, asr: 0 })
  })
})
