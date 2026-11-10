/** Open-Meteo answers as captured on 2026-11-10 for Berlin, and a fetch that serves them and records what was asked. */

export const BERLIN_FORECAST = {
  latitude: 52.512604,
  longitude: 13.419517,
  utc_offset_seconds: 3600,
  timezone: 'Europe/Berlin',
  current: { time: 1794312000, interval: 900, temperature_2m: 4.5, weather_code: 3, wind_speed_10m: 7.7, is_day: 1 },
  hourly: {
    time: [1794312000, 1794315600, 1794319200, 1794322800, 1794326400, 1794330000, 1794333600, 1794337200, 1794340800, 1794344400, 1794348000, 1794351600, 1794355200, 1794358800, 1794362400, 1794366000],
    temperature_2m: [4.5, 4.7, 5.2, 4.9, 4.6, 4.3, 4.2, 4.2, 4.3, 4.2, 4.1, 4.0, 3.7, 3.6, 3.5, 3.3],
    weather_code: [3, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  },
}

export const BERLIN_GEOCODING = {
  results: [{ id: 2950159, name: 'Berlin', latitude: 52.52437, longitude: 13.41053, elevation: 74, feature_code: 'PPLC', country_code: 'DE', timezone: 'Europe/Berlin', population: 3426354, country: 'Germany' }],
}

/** 2026-11-10 14:32 in Berlin. */
export const NOW = 1794317520

export type FakeUpstream = ((url: string) => Promise<Response>) & { calls: string[] }

/** Serves the Berlin forecast for any coordinate and geocodes only "Berlin"; `down` makes every call fail. */
export const fakeUpstream = ({ down = false, hang = false }: { down?: boolean; hang?: boolean } = {}): FakeUpstream => {
  const calls: string[] = []
  return Object.assign(
    async (url: string) => {
      calls.push(url)
      if (hang) return new Promise<Response>(() => undefined)
      if (down) throw new Error('network down')
      const { hostname, searchParams } = new URL(url)
      if (hostname === 'api.open-meteo.com') return Response.json(BERLIN_FORECAST)
      if (hostname === 'geocoding-api.open-meteo.com') return Response.json(searchParams.get('name')?.toLowerCase() === 'berlin' ? BERLIN_GEOCODING : { generationtime_ms: 0.1 })
      return new Response('not found', { status: 404 })
    },
    { calls },
  )
}
