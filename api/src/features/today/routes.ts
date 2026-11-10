import { createRoute, z } from '@hono/zod-openapi'
import { HAL_JSON, LinksSchema, problemResponses } from '../../kit/index.js'
import { HIJRI_MONTHS } from './hijri.js'
import { MOON_PHASES } from './moon.js'
import { ASR_RULES, METHOD_IDS, METHODS, PRAYERS } from './prayers.js'
import { CONDITIONS } from './weather.js'

export const TAG = { name: 'Today', description: 'Today at a place: dates, prayer times, sun and moon, weather.' }

export const REFRESH_AFTER_SECONDS = 1800

const epoch = (description: string, example = 1794317520) => z.number().int().openapi({ description: `${description} Unix seconds.`, example })

const TimeSchema = z
  .object({ time: z.string().openapi({ description: 'On the place’s wall clock, 24-hour `HH:MM`.', example: '05:21' }), at: epoch('The same instant.', 1794284460) })
  .openapi('TimeOfDay', { description: 'A time today, as the local clock shows it and as an instant.' })

const OffsetChangeSchema = z
  .object({ at: epoch('When the offset changes.', 1806195600), utcOffsetMin: z.number().int().openapi({ description: 'Minutes east of UTC from then on.', example: 120 }) })
  .openapi('OffsetChange', { description: 'The next change of the place’s UTC offset (daylight saving starting or ending).' })

const PlaceSchema = z
  .object({
    city: z.string().nullable().openapi({ description: 'The city, when known: null for bare coordinates and for addresses Cloudflare places in no city.', example: 'Berlin' }),
    country: z.string().nullable().openapi({ description: 'ISO 3166-1 alpha-2 country code, null when unknown.', example: 'DE' }),
    lat: z.number().openapi({ description: 'Latitude used, rounded to 2 decimals.', example: 52.52 }),
    lon: z.number().openapi({ description: 'Longitude used, rounded to 2 decimals.', example: 13.41 }),
    tz: z.string().openapi({ description: 'IANA time zone every local time here is in.', example: 'Europe/Berlin' }),
    utcOffsetMin: z.number().int().openapi({ description: 'Minutes east of UTC at `now`.', example: 60 }),
    source: z.enum(['ip', 'query', 'dev']).openapi({ description: 'Where the place came from: the caller’s address (`ip`), the query (`query`), or the local `DEV_PLACE` variable (`dev`).', example: 'query' }),
    tzSource: z.enum(['query', 'coordinates', 'ip', 'dev']).openapi({ description: 'Where the zone came from: the `tz` parameter, the coordinates (the forecast or the geocoder names it), the caller’s address, or `DEV_PLACE`. `ip` next to `source: query` means the zone lookup failed and the caller’s own zone was assumed: pass `tz`.', example: 'coordinates' }),
    nextOffsetChange: OffsetChangeSchema.nullable().openapi({ description: 'The next UTC-offset change within 400 days, null in a zone without one.' }),
  })
  .openapi('Place', { description: 'Where and in which zone this answer is for.' })

const HijriSchema = z
  .object({
    day: z.number().int().openapi({ description: 'Day of the month, 1–30.', example: 30 }),
    month: z.enum(HIJRI_MONTHS).openapi({ description: 'Month name, ASCII.', example: 'Jumada al-Ula' }),
    monthNumber: z.number().int().openapi({ description: 'Month, 1–12.', example: 5 }),
    year: z.number().int().openapi({ description: 'Hijri year.', example: 1448 }),
    calendar: z.enum(['umalqura', 'tabular']).openapi({ description: '`umalqura` (Saudi Umm al-Qura), or `tabular` (arithmetic; may be a day off) when the runtime lacks it.', example: 'umalqura' }),
  })
  .openapi('HijriDate', { description: 'The Hijri date of the Gregorian date, by the civil day (it does not roll over at Maghrib).' })

const DateSchema = z
  .object({
    gregorian: z.string().openapi({ description: 'The local date, ISO 8601.', example: '2026-11-10' }),
    weekday: z.string().openapi({ description: 'English weekday name.', example: 'Tuesday' }),
    hijri: HijriSchema,
  })
  .openapi('DateToday', { description: 'Today’s date at the place.' })

const PrayersSchema = z
  .object({
    method: z.enum(METHOD_IDS).openapi({ description: 'The calculation method used.', example: 'mwl' }),
    asrRule: z.enum(ASR_RULES).openapi({ description: 'The Asr shadow rule used (the `asr` parameter).', example: 'standard' }),
    highLatitudeRule: z.enum(['middleOfTheNight', 'seventhOfTheNight']).openapi({ description: 'The rule that bounds Fajr and Isha where twilight is long or never ends: a seventh of the night beyond 48° latitude, else the middle of the night. It names the rule in force for the latitude, not whether it moved today’s times.', example: 'seventhOfTheNight' }),
    estimated: z.boolean().openapi({ description: 'True on a day the sun does not rise or does not set here: the times are those of the nearest latitude that has a day and a night.', example: false }),
    fajr: TimeSchema,
    sunrise: TimeSchema,
    dhuhr: TimeSchema,
    asr: TimeSchema,
    maghrib: TimeSchema,
    isha: TimeSchema,
    next: z.object({ name: z.enum(PRAYERS).openapi({ description: 'The next of the five prayers after `now` (sunrise is not one).', example: 'maghrib' }), at: epoch('When it starts.', 1794324060) }).openapi('NextPrayer', { description: 'The prayer that comes next; tomorrow’s Fajr after Isha.' }),
    tomorrowFajr: TimeSchema,
  })
  .openapi('Prayers', { description: 'Today’s prayer times at the place, computed here with the adhan library, each rounded to the minute.' })

const SkySchema = z
  .object({
    sunrise: z.number().int().nullable().openapi({ description: 'Sunrise today, Unix seconds; null on a day the sun does not rise.', example: 1794291540 }),
    sunset: z.number().int().nullable().openapi({ description: 'Sunset today, Unix seconds; null on a day the sun does not set.', example: 1794324060 }),
    moon: z
      .object({
        phase: z.number().openapi({ description: 'Position in the cycle, 0 ≤ phase < 1: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter.', example: 0.043 }),
        illumination: z.number().openapi({ description: 'Lit fraction of the disc, 0–1.', example: 0.02 }),
        name: z.enum(MOON_PHASES).openapi({ description: 'The phase by name; a principal phase is named within about 21 hours of its instant.', example: 'waxingCrescent' }),
      })
      .openapi('Moon', { description: 'The Moon at `now`.' }),
  })
  .openapi('Sky', { description: 'Sun and moon, computed here.' })

const ConditionSchema = z.enum(CONDITIONS).openapi('Condition', { description: 'Weather in one word, mapped from the WMO code.', example: 'cloud' })

const WeatherSchema = z
  .object({
    tempC: z.number().openapi({ description: 'Air temperature at 2 m, °C.', example: 4.5 }),
    condition: ConditionSchema,
    windKmh: z.number().int().openapi({ description: 'Wind at 10 m, km/h.', example: 8 }),
    isDay: z.boolean().openapi({ description: 'Whether it is daylight, for choosing an icon.', example: true }),
    observedAt: epoch('The instant the current values are for.', 1794317400),
    hourly: z
      .array(
        z
          .object({ at: epoch('The instant.', 1794326400), hour: z.number().int().openapi({ description: 'Its hour on the local clock, 0–23.', example: 17 }), tempC: z.number().openapi({ description: 'Air temperature, °C.', example: 4.6 }), condition: ConditionSchema })
          .openapi('HourlyPoint', { description: 'The forecast at one hour.' }),
      )
      .openapi({ description: 'Up to four points three hours apart, the first being the first whole hour more than two hours after `now`.' }),
  })
  .openapi('Weather', { description: 'Current weather and a short forecast, from Open-Meteo, at most 15 minutes old.' })

export const TodaySchema = z
  .object({
    now: epoch('The server’s clock when it answered, for setting a device clock.'),
    refreshAfterS: z.number().int().openapi({ description: 'Seconds to wait before asking again.', example: REFRESH_AFTER_SECONDS }),
    place: PlaceSchema,
    date: DateSchema,
    prayers: PrayersSchema,
    sky: SkySchema,
    weather: WeatherSchema.nullable().openapi({ description: 'Null when Open-Meteo could not be reached; everything else is computed here and still answers.' }),
    _links: LinksSchema,
  })
  .openapi('Today', { description: 'Today at one place: clock, place, dates, prayer times, sun and moon, weather.' })

export type Today = z.infer<typeof TodaySchema>

const methodList = METHOD_IDS.map((id) => `\`${id}\` ${METHODS[id].name}`).join(', ')

export const TodayQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional().openapi({ description: 'Latitude in degrees, with `lon`. Without `lat`/`lon` or `city`, the place is the caller’s, from its address.', example: 52.52 }),
  lon: z.coerce.number().min(-180).max(180).optional().openapi({ description: 'Longitude in degrees, east positive, with `lat`.', example: 13.405 }),
  city: z.string().trim().min(1).max(80).optional().openapi({ description: 'A city name to look up instead of `lat`/`lon`; the best match wins, so check `place` in the answer. E.g. `Berlin`. Not together with `lat`/`lon`: the example call here uses those.' }),
  tz: z.string().trim().min(1).max(64).optional().openapi({ description: 'IANA time zone to use. Send it with `lat`/`lon` when you know it: without it the zone comes from the forecast upstream.', example: 'Europe/Berlin' }),
  method: z.enum(METHOD_IDS).default('mwl').openapi({ description: `Prayer calculation method: ${methodList}.`, example: 'mwl' }),
  asr: z.enum(ASR_RULES).default('standard').openapi({ description: 'Asr shadow rule: `standard` (Shafi, Maliki, Hanbali: shadow equals the object) or `hanafi` (twice the object).', example: 'standard' }),
})

export const getTodayRoute = createRoute({
  method: 'get',
  path: '/api/v1/today',
  operationId: 'getToday',
  tags: [TAG.name],
  summary: 'Today at a place',
  description:
    'Everything a clock-like display shows about today at one place, in one small document: the time and zone, Gregorian and Hijri date, the five prayer times with sunrise, the moon, and the weather. With no parameters the place is the caller’s own, located from its address; pass `lat`+`lon` (and `tz`) or `city` for another. Needs no key. Prayer times, dates and the moon are computed here and always answer; `weather` is null when its upstream is down.',
  security: [],
  request: { query: TodayQuerySchema },
  responses: {
    200: { description: 'Today at the place.', content: { [HAL_JSON]: { schema: TodaySchema } } },
    ...problemResponses(400, 404, 429, 503),
  },
})
