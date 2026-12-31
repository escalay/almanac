import { z } from '@hono/zod-openapi'
import { mcpTool } from '../../kit/mcp/index.js'
import { ASR_RULES, METHOD_IDS } from './prayers.js'
import { TodaySchema, type Today } from './routes.js'

const summarize = (today: Today) => {
  const { place, date, prayers, sky, weather } = today
  const where = [place.city, place.country].filter(Boolean).join(', ') || `${place.lat}, ${place.lon}`
  const times = (['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((name) => `${name} ${prayers[name].time}`).join(', ')
  return [
    `${where} (${place.tz}): ${date.weekday} ${date.gregorian}, ${date.hijri.day} ${date.hijri.month} ${date.hijri.year} AH (${date.hijri.calendar}).`,
    `Prayers (${prayers.method}, asr ${prayers.asrRule}${prayers.estimated ? ', estimated: no sunrise or sunset here today' : ''}): ${times}. Next: ${prayers.next.name} (Unix ${prayers.next.at}). Tomorrow's fajr ${prayers.tomorrowFajr.time}. Each time's Unix seconds are in the structured content, as at.`,
    `Moon: ${sky.moon.name}, ${Math.round(sky.moon.illumination * 100)}% lit.`,
    weather ? `Weather: ${weather.tempC} °C, ${weather.condition}, wind ${weather.windKmh} km/h.` : 'Weather: unavailable right now.',
  ].join('\n')
}

export const TODAY_TOOLS = [
  mcpTool({
    name: 'get_today',
    cli: { name: 'today view', examples: [{ run: 'today view --city Berlin', about: 'Look up today in Berlin' }] },
    title: 'Today at a place',
    description: 'Today at one place: local date and Hijri date, the five prayer times with sunrise, the moon phase and the current weather. Give `lat` and `lon` (with `tz` when known) or `city`; a call through MCP carries no location of its own.',
    input: z.object({
      lat: z.number().min(-90).max(90).optional().describe('Latitude in degrees, with lon.'),
      lon: z.number().min(-180).max(180).optional().describe('Longitude in degrees, east positive, with lat.'),
      city: z.string().optional().describe('A city name instead of lat and lon, e.g. "Berlin".'),
      tz: z.string().optional().describe('IANA time zone, e.g. Europe/Berlin; send it with lat and lon when known.'),
      method: z.enum(METHOD_IDS).optional().describe('Prayer calculation method; default mwl.'),
      asr: z.enum(ASR_RULES).optional().describe('Asr shadow rule; default standard.'),
    }),
    output: TodaySchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
    call: (query) => ({ path: '/api/v1/today', query }),
    summarize,
  }),
]
