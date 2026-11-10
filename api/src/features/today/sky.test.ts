import { describe, expect, it } from 'vitest'
import { hasUmalqura, hijriOf, tabularHijri } from './hijri.js'
import { moonAt, moonElongation } from './moon.js'
import { clockTime, isZone, nextOffsetChange, utcOffsetMinutes, wallClock } from './zone.js'

const at = (iso: string) => Date.parse(iso) / 1000
/** Degrees between the computed elongation and the one a new (0) or full (180) moon has. */
const offBy = (iso: string, elongation: number) => Math.abs(((moonElongation(at(iso)) - elongation + 540) % 360) - 180)

describe('the moon', () => {
  // Eclipses pin the instants: a solar eclipse is a new moon, a lunar eclipse a full one
  it('is new at the solar eclipses of 2017-08-21, 2024-04-08 and 2026-08-12', () => {
    for (const instant of ['2017-08-21T18:30:00Z', '2024-04-08T18:21:00Z', '2026-08-12T17:37:00Z']) {
      expect(offBy(instant, 0), instant).toBeLessThan(0.5)
      expect(moonAt(at(instant))).toMatchObject({ name: 'new', illumination: 0 })
    }
  })

  it('is full at the lunar eclipses of 2000-01-21 and 2025-09-07', () => {
    for (const instant of ['2000-01-21T04:40:00Z', '2025-09-07T18:09:00Z']) {
      expect(offBy(instant, 180), instant).toBeLessThan(0.5)
      expect(moonAt(at(instant))).toMatchObject({ name: 'full', illumination: 1 })
    }
  })

  it('names the phases between and keeps phase below 1', () => {
    expect(moonAt(at('2026-08-16T12:00:00Z')).name).toBe('waxingCrescent')
    expect(moonAt(at('2026-08-24T12:00:00Z')).name).toBe('waxingGibbous')
    expect(moonAt(at('2026-09-01T12:00:00Z')).name).toBe('waningGibbous')
    expect(moonAt(at('2026-09-08T12:00:00Z')).name).toBe('waningCrescent')
    for (let day = 0; day < 60; day++) {
      const { phase, illumination } = moonAt(at('2026-08-01T00:00:00Z') + day * 43_200)
      expect(phase).toBeGreaterThanOrEqual(0)
      expect(phase).toBeLessThan(1)
      expect(illumination).toBeGreaterThanOrEqual(0)
      expect(illumination).toBeLessThanOrEqual(1)
    }
  })
})

describe('the Hijri date', () => {
  it('follows Umm al-Qura where the runtime has it', () => {
    expect(hasUmalqura()).toBe(true)
    expect(hijriOf({ year: 2026, month: 11, day: 10 })).toEqual({ day: 30, month: 'Jumada al-Ula', monthNumber: 5, year: 1448, calendar: 'umalqura' })
    expect(hijriOf({ year: 2026, month: 2, day: 18 })).toMatchObject({ day: 1, month: 'Ramadan', year: 1447 })
    expect(hijriOf({ year: 2026, month: 6, day: 16 })).toMatchObject({ day: 1, month: 'Muharram', year: 1448 })
  })

  it('has a tabular fallback that agrees with the arithmetic civil calendar', () => {
    const civil = new Intl.DateTimeFormat('en-u-ca-islamic-civil-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' })
    expect(civil.resolvedOptions().calendar).toBe('islamic-civil')
    for (let day = 0; day < 4000; day += 7) {
      const date = new Date(Date.UTC(2020, 0, 1 + day, 12))
      const parts = Object.fromEntries(civil.formatToParts(date).map((part) => [part.type, Number(part.value)]))
      const got = tabularHijri({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() })
      expect([got.year, got.monthNumber, got.day], date.toISOString()).toEqual([parts.year, parts.month, parts.day])
    }
    expect(tabularHijri({ year: 2026, month: 11, day: 10 }).calendar).toBe('tabular')
  })
})

describe('zones', () => {
  it('reads the wall clock and the offset', () => {
    expect(wallClock('Europe/Berlin', at('2026-11-10T13:32:00Z'))).toMatchObject({ year: 2026, month: 11, day: 10, hour: 14, minute: 32, weekday: 'Tuesday' })
    expect(clockTime('Europe/Berlin', at('2026-11-10T23:05:00Z'))).toBe('00:05')
    expect(utcOffsetMinutes('Europe/Berlin', at('2026-11-10T13:32:00Z'))).toBe(60)
    expect(utcOffsetMinutes('Asia/Kolkata', at('2026-11-10T13:32:00Z'))).toBe(330)
    expect(utcOffsetMinutes('America/St_Johns', at('2026-11-10T13:32:00Z'))).toBe(-210)
  })

  it('finds the next offset change to the second, or none', () => {
    expect(nextOffsetChange('Europe/Berlin', at('2026-11-10T13:32:00Z'))).toEqual({ at: at('2027-03-28T01:00:00Z'), utcOffsetMin: 120 })
    expect(nextOffsetChange('Europe/Berlin', at('2026-07-01T00:00:00Z'))).toEqual({ at: at('2026-10-25T01:00:00Z'), utcOffsetMin: 60 })
    expect(nextOffsetChange('Australia/Lord_Howe', at('2026-07-01T00:00:00Z'))).toEqual({ at: at('2026-10-03T15:30:00Z'), utcOffsetMin: 660 })
    expect(nextOffsetChange('Asia/Riyadh', at('2026-11-10T13:32:00Z'))).toBeNull()
    expect(nextOffsetChange('UTC', at('2026-11-10T13:32:00Z'))).toBeNull()
  })

  it('tells a zone from a typo', () => {
    expect(isZone('Europe/Berlin')).toBe(true)
    expect(isZone('Europe/Berlim')).toBe(false)
  })
})
