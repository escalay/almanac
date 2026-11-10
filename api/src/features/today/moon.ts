/**
 * The Moon's phase from the low-precision series of the Astronomical Almanac: the ecliptic longitudes of the Moon
 * (six periodic terms) and the Sun, good to about 0.3°, which is under an hour of phase.
 */

export const MOON_PHASES = ['new', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'full', 'waningGibbous', 'lastQuarter', 'waningCrescent'] as const
export type MoonPhaseName = (typeof MOON_PHASES)[number]

const J2000 = 946_728_000
const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180)
const turn = (degrees: number) => ((degrees % 360) + 360) % 360

/** Degrees the Moon is east of the Sun along the ecliptic: 0 new, 90 first quarter, 180 full, 270 last quarter. */
export const moonElongation = (epochSeconds: number) => {
  const days = (epochSeconds - J2000) / 86_400
  const centuries = days / 36_525
  const moon =
    218.32 + 481_267.881 * centuries +
    6.29 * sin(135.0 + 477_198.87 * centuries) -
    1.27 * sin(259.3 - 413_335.36 * centuries) +
    0.66 * sin(235.7 + 890_534.22 * centuries) +
    0.21 * sin(269.9 + 954_397.74 * centuries) -
    0.19 * sin(357.5 + 35_999.05 * centuries) -
    0.11 * sin(186.5 + 966_404.03 * centuries)
  const anomaly = 357.528 + 0.985_600_3 * days
  const sun = 280.46 + 0.985_647_4 * days + 1.915 * sin(anomaly) + 0.02 * sin(2 * anomaly)
  return turn(moon - sun)
}

/** A principal phase is named within this fraction of a cycle either side of it (about 21 hours). */
const PRINCIPAL_WINDOW = 0.03

const nameOf = (phase: number): MoonPhaseName => {
  const nearest = Math.round(phase * 4) % 4
  if (Math.abs(phase * 4 - Math.round(phase * 4)) <= PRINCIPAL_WINDOW * 4) return MOON_PHASES[nearest * 2]!
  return MOON_PHASES[Math.floor(phase * 4) * 2 + 1]!
}

const round = (value: number, digits: number) => Number(value.toFixed(digits))

export const moonAt = (epochSeconds: number) => {
  const elongation = moonElongation(epochSeconds)
  const phase = elongation / 360
  return { phase: round(phase, 3) % 1, illumination: round((1 - Math.cos((elongation * Math.PI) / 180)) / 2, 2), name: nameOf(phase) }
}
