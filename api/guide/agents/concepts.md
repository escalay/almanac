# Concepts

One resource, **today**: a snapshot of one day at one place, taken at `now`.

## The place

Chosen in this order:

| You send | Place | `place.source` | Zone (`place.tzSource`) |
|---|---|---|---|
| `lat` + `lon` | those coordinates, rounded to 2 decimals; `city` and `country` are `null` | `query` | `tz` if sent (`query`), else the zone the forecast names for the coordinates (`coordinates`) |
| `city` | the geocoder's best match for the name | `query` | the match's zone (`coordinates`), or `tz` if sent |
| nothing | where Cloudflare places the caller's address | `ip` | Cloudflare's zone for the address (`ip`), or `tz` if sent |

`lat` without `lon`, or `city` together with `lat`/`lon`, is a 400. A call with no place and no location on the
request (an MCP call, a local run) is a 400 asking for `lat` and `lon`.

Bare coordinates need the forecast upstream to name their zone. When it is down and no earlier answer is remembered,
the caller's own zone is assumed (`tzSource: "ip"`), and with no caller location the call is a 503 `upstream` saying
to pass `tz`. Coordinates with `tz` never depend on an upstream.

`place.nextOffsetChange` is the next instant the zone's UTC offset changes (daylight saving starting or ending) with
the offset from then on, or `null` in a zone with none in the next 400 days.

## Prayer times

Computed by the API with the [adhan](https://github.com/batoulapps/adhan-js) library for the local date at `now`,
each rounded to the minute. `method` picks the Fajr and Isha angles (default `mwl`, the Muslim World League); `asr`
picks the shadow rule (`standard` or `hanafi`). `prayers.method` and `prayers.asrRule` echo what was used.

- **Long twilight.** `prayers.highLatitudeRule` caps how far Fajr and Isha may sit from sunrise and sunset: a seventh
  of the night beyond 48° latitude, half the night elsewhere. It decides the times where the sun never reaches the
  method's angle (Berlin in June), and also on any night where the angle is reached further out than the cap: in
  Tromsø in November Fajr is a seventh of the night before sunrise, about an hour later than the 18° instant. This
  is how adhan applies the rule. The field names the rule for the latitude, not whether it moved today's times.
- **No sunrise or sunset.** Inside a polar circle on a day the sun stays up or stays down, there is nothing to
  compute. The API then gives the times of the nearest latitude, on the same meridian, that has a normal day, and sets
  `prayers.estimated: true`. `sky.sunrise` and `sky.sunset` stay honest: `null` for the one that does not happen.
- `prayers.sunrise` is the end of Fajr's time, not a prayer; `prayers.next` is the next of the five prayers after
  `now`, and after Isha it is tomorrow's Fajr (`prayers.tomorrowFajr`).

Mosques publish their own timetables, which can differ from any calculation by a few minutes. Against the published
Berlin times for 10 November 2026 the API is within 2 minutes on all six.

## Dates

`date.gregorian` and `date.weekday` are the local date at the place. `date.hijri` is that civil date in the Umm
al-Qura calendar (`calendar: "umalqura"`), which is calculated in advance; countries that announce months by moon
sighting can be a day apart from it. It does not roll over at Maghrib. `calendar: "tabular"` means the runtime had no
Umm al-Qura data and the arithmetic calendar was used, which can be one more day off.

## Sun and moon

`sky.sunrise` and `sky.sunset` are from the same calculation as the prayer times. `sky.moon.phase` is the position
in the cycle (0 new, 0.5 full), from a short series good to under an hour; `illumination` is the lit fraction of the
disc. It says nothing about whether the crescent can be seen.

## Weather

From [Open-Meteo](https://open-meteo.com), kept 15 minutes per rounded coordinate, so two calls close together
return the same `weather.observedAt`. `condition` is one of `clear`, `partly`, `cloud`, `fog`, `drizzle`, `rain`,
`snow`, `thunder`. `hourly` holds up to four points three hours apart.

## Privacy

The caller's address is used only to count calls for the rate limit and, with no place in the query, as the place
Cloudflare derives from it. It is never stored, logged or sent to an upstream; upstreams see a rounded coordinate or
a city name.
