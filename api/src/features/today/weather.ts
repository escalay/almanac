/** A forecast as the few fields a small display draws: the current conditions and four points three hours apart. */
import type { Forecast } from './upstream.js'
import { wallClock } from './zone.js'

export const CONDITIONS = ['clear', 'partly', 'cloud', 'fog', 'drizzle', 'rain', 'snow', 'thunder'] as const
export type Condition = (typeof CONDITIONS)[number]

/** WMO 4677 weather codes as Open-Meteo reports them; an unknown code reads as cloud. */
export const conditionOf = (code: number): Condition => {
  if (code <= 1) return 'clear'
  if (code === 2) return 'partly'
  if (code === 3) return 'cloud'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'thunder'
  return 'cloud'
}

const HOUR = 3600
const STEP_HOURS = 3
const POINTS = 4

const tenth = (value: number) => Math.round(value * 10) / 10

export const weatherFrom = (forecast: Forecast, nowSeconds: number, tz: string) => {
  const { time, temperature_2m: temperatures, weather_code: codes } = forecast.hourly
  // The first whole hour more than two hours ahead, then every third hour
  const first = time.findIndex((at) => at > nowSeconds + (STEP_HOURS - 1) * HOUR)
  const hourly = first < 0 ? [] : Array.from({ length: POINTS }, (_, point) => first + point * STEP_HOURS).flatMap((index) => {
    const at = time[index]
    const tempC = temperatures[index]
    const code = codes[index]
    return at === undefined || tempC == null || code == null ? [] : [{ at, hour: wallClock(tz, at).hour, tempC: tenth(tempC), condition: conditionOf(code) }]
  })
  return {
    tempC: tenth(forecast.current.temperature_2m),
    condition: conditionOf(forecast.current.weather_code),
    windKmh: Math.round(forecast.current.wind_speed_10m),
    isDay: forecast.current.is_day === 1,
    observedAt: forecast.current.time,
    hourly,
  }
}
