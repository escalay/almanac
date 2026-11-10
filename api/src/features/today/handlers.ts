import type { OpenAPIHono } from '@hono/zod-openapi'
import { linksOf, originOf, pathWith, ProblemError } from '../../kit/index.js'
import { hijriOf, type GregorianDate } from './hijri.js'
import { moonAt } from './moon.js'
import { locate, type CfLocation, type Located } from './place.js'
import { nextDate, PRAYERS, prayersOn, previousDate, type AsrRule, type DayOfPrayers, type MethodId } from './prayers.js'
import { getTodayRoute, REFRESH_AFTER_SECONDS, type Today } from './routes.js'
import { forecastFor, rememberedZone, type Forecast, type Outbound } from './upstream.js'
import { weatherFrom } from './weather.js'
import { clockTime, isoDate, isZone, nextOffsetChange, utcOffsetMinutes, wallClock } from './zone.js'

export type TodayContext = { outbound: Outbound; now: () => number; devPlace: string | undefined }

type Zone = { tz: string; tzSource: Today['place']['tzSource'] }

/** The zone of a located place: its own, else the one its coordinates have, else the caller's as a last resort. */
const zoneOf = async (located: Located, askedTz: string | undefined, forecast: Forecast | null, cf: CfLocation | undefined, outbound: Outbound): Promise<Zone> => {
  if (askedTz) return { tz: askedTz, tzSource: 'query' }
  if (located.tz) return { tz: located.tz, tzSource: located.source === 'query' ? 'coordinates' : located.source }
  const named = forecast && isZone(forecast.timezone) ? forecast.timezone : await rememberedZone(outbound, located.lat, located.lon)
  if (named) return { tz: named, tzSource: 'coordinates' }
  if (cf?.timezone && isZone(cf.timezone)) return { tz: cf.timezone, tzSource: 'ip' }
  throw new ProblemError('upstream', { detail: 'The time zone of these coordinates comes from the forecast upstream (Open-Meteo), which did not answer. Pass tz (an IANA zone such as Europe/Berlin) with lat and lon and this call needs no upstream.' })
}

/**
 * The prayers of a local civil date. adhan places a day by longitude, so where the zone sits across the date line from
 * its meridian (Samoa, Tonga, Kiritimati) its answer is a day off: take the neighbouring day whose Dhuhr is on the date.
 */
const prayersOnLocalDate = (calculation: Omit<Parameters<typeof prayersOn>[0], 'date'>, date: GregorianDate, tz: string): DayOfPrayers => {
  const day = prayersOn({ ...calculation, date })
  const landed = isoDate(wallClock(tz, day.times.dhuhr))
  if (landed === isoDate(date)) return day
  return prayersOn({ ...calculation, date: landed > isoDate(date) ? previousDate(date) : nextDate(date) })
}

export const today = async ({ query, cf, context }: { query: { lat?: number; lon?: number; city?: string; tz?: string; method: MethodId; asr: AsrRule }; cf: CfLocation | undefined; context: TodayContext }): Promise<Omit<Today, '_links'>> => {
  const { outbound } = context
  const now = Math.floor(context.now())
  const located = await locate({ query, cf, devPlace: context.devPlace, outbound })
  const forecast = await forecastFor(outbound, located.lat, located.lon)
  const { tz, tzSource } = await zoneOf(located, query.tz, forecast, cf, outbound)

  const local = wallClock(tz, now)
  const time = (at: number) => ({ time: clockTime(tz, at), at })
  const calculation = { lat: located.lat, lon: located.lon, method: query.method, asr: query.asr }
  const day = prayersOnLocalDate(calculation, local, tz)
  const tomorrowFajr = prayersOnLocalDate(calculation, nextDate(local), tz).times.fajr
  const upcoming = PRAYERS.find((name) => day.times[name] > now)

  return {
    now,
    refreshAfterS: REFRESH_AFTER_SECONDS,
    place: { city: located.city, country: located.country, lat: located.lat, lon: located.lon, tz, utcOffsetMin: utcOffsetMinutes(tz, now), source: located.source, tzSource, nextOffsetChange: nextOffsetChange(tz, now) },
    date: { gregorian: isoDate(local), weekday: local.weekday, hijri: hijriOf(local) },
    prayers: {
      method: query.method,
      asrRule: query.asr,
      highLatitudeRule: day.highLatitudeRule,
      estimated: day.estimated,
      fajr: time(day.times.fajr),
      sunrise: time(day.times.sunrise),
      dhuhr: time(day.times.dhuhr),
      asr: time(day.times.asr),
      maghrib: time(day.times.maghrib),
      isha: time(day.times.isha),
      next: upcoming ? { name: upcoming, at: day.times[upcoming] } : { name: 'fajr', at: tomorrowFajr },
      tomorrowFajr: time(tomorrowFajr),
    },
    sky: { sunrise: day.sun.rise, sunset: day.sun.set, moon: moonAt(now) },
    weather: forecast ? weatherFrom(forecast, now, tz) : null,
  }
}

export const registerToday = (app: OpenAPIHono, context: TodayContext) => {
  app.openapi(getTodayRoute, async (c) => {
    const query = c.req.valid('query')
    const cf = (c.req.raw as Request & { cf?: CfLocation }).cf
    const body = await today({ query, cf, context })
    const sent = Object.fromEntries(new URL(c.req.url).searchParams)
    return c.json({ ...body, _links: linksOf(originOf(c), { self: pathWith('/api/v1/today', sent) }) }, 200)
  })
}
