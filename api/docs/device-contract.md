# Device contract: `GET /api/v1/today`

What firmware is written against. The path is **`/api/v1/today`**, not `/v1/today`: the house API standard puts
every resource under `/api`. Local: `http://<dev-machine>:8790/api/v1/today` (`pnpm dev`). Production:
`https://almanac.aaho.cloud/api/v1/today`.

- No key, no headers needed. `GET` only.
- Success is `200` with `Content-Type: application/hal+json` (plain JSON with a `_links` member).
- Every error is `application/problem+json`; branch on its `code`.
- Fields are only ever added. Ignore members you do not know, and give every enum a default branch.

## Request

| Parameter | Meaning |
|---|---|
| (none) | the caller's own place, from Cloudflare's location of its address |
| `lat`, `lon` | decimal degrees, always together; rounded to 2 decimals by the server |
| `tz` | IANA zone, e.g. `Europe/Berlin`. **Send it whenever you send `lat`/`lon`**: without it the zone comes from the weather upstream |
| `city` | a name to geocode instead of `lat`/`lon` (not both) |
| `method` | `mwl` (default), `egyptian`, `karachi`, `ummalqura`, `dubai`, `moonsighting`, `isna`, `kuwait`, `qatar`, `singapore`, `tehran`, `turkey` |
| `asr` | `standard` (default) or `hanafi` |

Any other parameter is a `400`. Recommended for a device with a configured place:
`/api/v1/today?lat=52.52&lon=13.405&tz=Europe/Berlin`. For a device that should just work where it is plugged in:
no parameters.

## Example: Berlin, 2026-11-10 14:32 local

`GET https://almanac.aaho.cloud/api/v1/today?lat=52.52&lon=13.405`, produced by `pnpm example`: the real handler with
its clock pinned to 14:32 (`now` 1794317520) and the weather fetched live from Open-Meteo when the example was made,
at 13:17 the same day, so `weather.observedAt` is 13:15 and not within 15 minutes of `now` as it is in service.
Pretty-printed here; the server sends it minified.

```json
{
  "now": 1794317520,
  "refreshAfterS": 1800,
  "place": {
    "city": null,
    "country": null,
    "lat": 52.52,
    "lon": 13.41,
    "tz": "Europe/Berlin",
    "utcOffsetMin": 60,
    "source": "query",
    "tzSource": "coordinates",
    "nextOffsetChange": {
      "at": 1806195600,
      "utcOffsetMin": 120
    }
  },
  "date": {
    "gregorian": "2026-11-10",
    "weekday": "Tuesday",
    "hijri": {
      "day": 30,
      "month": "Jumada al-Ula",
      "monthNumber": 5,
      "year": 1448,
      "calendar": "umalqura"
    }
  },
  "prayers": {
    "method": "mwl",
    "asrRule": "standard",
    "highLatitudeRule": "seventhOfTheNight",
    "estimated": false,
    "fajr": {
      "time": "05:21",
      "at": 1794284460
    },
    "sunrise": {
      "time": "07:19",
      "at": 1794291540
    },
    "dhuhr": {
      "time": "11:51",
      "at": 1794307860
    },
    "asr": {
      "time": "13:55",
      "at": 1794315300
    },
    "maghrib": {
      "time": "16:21",
      "at": 1794324060
    },
    "isha": {
      "time": "18:13",
      "at": 1794330780
    },
    "next": {
      "name": "maghrib",
      "at": 1794324060
    },
    "tomorrowFajr": {
      "time": "05:22",
      "at": 1794370920
    }
  },
  "sky": {
    "sunrise": 1794291540,
    "sunset": 1794324060,
    "moon": {
      "phase": 0.04,
      "illumination": 0.02,
      "name": "waxingCrescent"
    }
  },
  "weather": {
    "tempC": 4.5,
    "condition": "partly",
    "windKmh": 7,
    "isDay": true,
    "observedAt": 1794312900,
    "hourly": [
      {
        "at": 1794326400,
        "hour": 17,
        "tempC": 4.6,
        "condition": "cloud"
      },
      {
        "at": 1794337200,
        "hour": 20,
        "tempC": 4.2,
        "condition": "cloud"
      },
      {
        "at": 1794348000,
        "hour": 23,
        "tempC": 4.1,
        "condition": "cloud"
      },
      {
        "at": 1794358800,
        "hour": 2,
        "tempC": 3.6,
        "condition": "cloud"
      }
    ]
  },
  "_links": {
    "self": {
      "href": "https://almanac.aaho.cloud/api/v1/today?lat=52.52&lon=13.405"
    }
  }
}
```

**Size:** 1374 bytes as sent (minified, UTF-8, uncompressed), 1045 bytes with `weather: null`. A long city and zone
name add under 60 bytes. Budget 2 KB for the body; a test fails the build at 2500. All strings are ASCII.

## Fields

Every `at`, `now`, `observedAt`, `sunrise`, `sunset` is **Unix seconds (UTC)**. Every `time` is `HH:MM`, 24-hour, on
the wall clock of `place.tz`. "Nullable" is said where it applies; nothing else is ever null or missing.

| Field | Meaning |
|---|---|
| `now` | the server's clock when it answered: set the device clock from it |
| `refreshAfterS` | seconds to wait before the next fetch (1800) |
| `place.city` | city name, folded to ASCII (`Malmo`); **null** for `lat`/`lon` requests and for addresses Cloudflare places in no city |
| `place.country` | ISO 3166-1 alpha-2 code; **null** when unknown (always for `lat`/`lon` requests) |
| `place.lat`, `place.lon` | the coordinates used, rounded to 2 decimals |
| `place.tz` | the IANA zone all local values are in |
| `place.utcOffsetMin` | minutes east of UTC at `now` (60 = UTC+1; may be negative, may be a multiple of 15) |
| `place.source` | `ip` (located from the caller's address), `query` (`lat`/`lon` or `city`), `dev` (local `DEV_PLACE` only) |
| `place.tzSource` | `query` (`tz` sent), `coordinates` (the zone of the place), `ip` (the caller's zone), `dev`. `ip` with `source: "query"` means the zone lookup failed and the caller's zone was assumed |
| `place.nextOffsetChange` | the next DST change: `at` and the `utcOffsetMin` from then on; **null** in a zone with none in the next 400 days |
| `date.gregorian` | the local date, `YYYY-MM-DD` |
| `date.weekday` | English weekday name, `Monday` to `Sunday` |
| `date.hijri.day`, `.monthNumber`, `.year` | the Hijri date of that civil day, as integers (it does not roll over at Maghrib) |
| `date.hijri.month` | ASCII month name: `Muharram`, `Safar`, `Rabi al-Awwal`, `Rabi al-Thani`, `Jumada al-Ula`, `Jumada al-Akhirah`, `Rajab`, `Shaban`, `Ramadan`, `Shawwal`, `Dhu al-Qadah`, `Dhu al-Hijjah` (longest: 17 characters) |
| `date.hijri.calendar` | `umalqura` (verified available in the Workers runtime), or `tabular` if a runtime ever lacks it (arithmetic calendar, can be a day off) |
| `prayers.method` | the calculation method used (the `method` parameter) |
| `prayers.asrRule` | `standard` or `hanafi` (the `asr` parameter; named `asrRule` because `prayers.asr` is the time) |
| `prayers.highLatitudeRule` | `seventhOfTheNight` beyond 48° latitude, else `middleOfTheNight`: the cap on how far Fajr and Isha sit from sunrise and sunset. It applies whenever the method's angle falls outside it, so beyond about 60° it also shortens winter twilight (Tromsø in November: Fajr about an hour later than the 18° instant) |
| `prayers.estimated` | `true` on a day the sun does not rise or set at the place: the times are those of the nearest latitude with a normal day |
| `prayers.fajr` … `prayers.isha` | `fajr`, `sunrise`, `dhuhr`, `asr`, `maghrib`, `isha`: each `{ "time": "HH:MM", "at": <seconds> }`, rounded to the minute, never null |
| `prayers.next` | the next of the five prayers after `now` (`sunrise` is never `next`): `name` and `at`; after Isha it is tomorrow's Fajr |
| `prayers.tomorrowFajr` | Fajr of the next local day, `{ time, at }` |
| `sky.sunrise`, `sky.sunset` | the real sunrise and sunset today; **null** for the one that does not happen (polar day or night). Outside polar days `sunrise` equals `prayers.sunrise.at`, and `sunset` equals `prayers.maghrib.at` except with `tehran`, `turkey`, `dubai` and `moonsighting`, whose Maghrib is some minutes after sunset |
| `sky.moon.phase` | position in the lunar cycle, 0 ≤ x < 1: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter |
| `sky.moon.illumination` | lit fraction of the disc, 0 to 1 |
| `sky.moon.name` | `new`, `waxingCrescent`, `firstQuarter`, `waxingGibbous`, `full`, `waningGibbous`, `lastQuarter`, `waningCrescent` |
| `weather` | **null** when the weather upstream cannot be reached; the rest of the document is unaffected |
| `weather.tempC` | air temperature now, °C, one decimal, may be negative |
| `weather.condition` | `clear`, `partly`, `cloud`, `fog`, `drizzle`, `rain`, `snow`, `thunder` |
| `weather.windKmh` | wind speed, km/h, integer |
| `weather.isDay` | daylight flag, for choosing a sun or moon icon |
| `weather.observedAt` | the instant the current values are for; at most 15 minutes behind `now` plus the upstream's own 15-minute step |
| `weather.hourly` | 0 to 4 points, 3 hours apart, the first being the first whole hour more than 2 hours after `now`; each `{ at, hour, tempC, condition }` with `hour` 0 to 23 on the local clock |
| `_links.self.href` | the URL of this document; devices can ignore `_links` |

## Errors

All have this shape; `errors` appears only on `400`. `detail` is written for a person and may change: branch on
`code` or the HTTP status.

```json
{
  "type": "https://almanac.aaho.cloud/problems/bad_request",
  "code": "bad_request",
  "title": "Bad request",
  "status": 400,
  "detail": "This request carries no location (it did not come through Cloudflare, or the address has none). Pass lat and lon, with tz when you know it, or city.",
  "instance": "bdb400a0-66f1-4dc9-84dc-6c35aca902f1",
  "errors": [
    { "in": "query", "path": "lat", "message": "needed: the request carries no location" },
    { "in": "query", "path": "lon", "message": "needed: the request carries no location" }
  ]
}
```

| Status | `code` | When | What a device does |
|---|---|---|---|
| 400 | `bad_request` | a bad or unknown parameter, `lat` without `lon`, `city` with `lat`/`lon`, an unknown `tz`; or no parameters and the request has no location | a firmware or configuration bug: show it, do not retry in a loop |
| 404 | `not_found` | no place matches `city` (or a wrong path) | show "place not found"; do not retry |
| 429 | `too_many_requests` | more than 60 calls in a minute from one address; carries `Retry-After: 60` | wait `Retry-After` seconds |
| 503 | `upstream` | `city` given and the geocoder is down; or `lat`/`lon` without `tz`, the forecast is down, no zone remembered for the coordinate and the caller has no location. Carries `Retry-After: 30` | retry after `Retry-After`; avoid it entirely by sending `lat`, `lon` and `tz` |
| 500 | `internal` | a bug here | keep the last document, retry at the next refresh |

A `429`, as sent:

```json
{
  "type": "https://almanac.aaho.cloud/problems/too_many_requests",
  "code": "too_many_requests",
  "title": "Too many requests",
  "status": 429,
  "detail": "More than 60 calls in 60 seconds from this address. Wait 60 seconds; one call every refreshAfterS seconds is all a display needs.",
  "instance": "adf6500f-05d0-45e3-8675-3f52fc5ab5db"
}
```

A weather outage is **not** an error: `200` with `"weather": null`.

## Fetching every 30 minutes

1. **Fetch, then schedule the next fetch `refreshAfterS` seconds later.** Do not align devices to the wall clock;
   add a few seconds of jitter. On boot and after a Wi-Fi reconnect, fetch at once.
2. **Set the clock from `now`** on every success (add half the request's round-trip time if you want the second
   right). Between fetches, count from it.
3. **Render from the `at` values.** For "time until next prayer", compare `at` with the device clock; when the clock
   passes `prayers.next.at`, pick the next of `dhuhr`, `asr`, `maghrib`, `isha`, then `tomorrowFajr`, from the
   document in hand. The `time` strings are for drawing as they are.
4. **Offline or a failed fetch: keep the last document.** Its prayer times hold for its `date.gregorian`. Retry after
   1, 2 and 5 minutes, then at each normal refresh. After local midnight without a fresh document, only
   `tomorrowFajr` is still right: show the rest as stale.
5. **Local time without the network:** local = clock + `place.utcOffsetMin` × 60. When `place.nextOffsetChange` is
   not null and the clock reaches its `at`, switch to its `utcOffsetMin`. That keeps a device right across a DST
   change it spends offline.
6. **Weather ages separately.** The server keeps a forecast 15 minutes per coordinate, so fetching more often than
   `refreshAfterS` gains nothing. When `weather` is null, keep showing the last one until its `observedAt` is more
   than about 2 hours old, then blank it.
7. **Do not send `Accept-Encoding`**, so the body comes uncompressed. The local server sends a `Content-Length`; that
   is not yet checked on the production edge, so accept a chunked body too.
8. **Give the request a 15 s timeout.** The server waits at most 4 s per upstream lookup (8 s with `city`), then
   answers without the weather.

## What the server guarantees

- Prayer times, dates, sun and moon are computed in the Worker and do not depend on any upstream. With `lat`, `lon`
  and `tz` (or with no parameters), the only things that can fail are the Worker itself and the rate limit.
- The response never contains the caller's address, and the address is never stored or logged.
- Verified against the expected Berlin times for 2026-11-10 (MWL, standard Asr): Fajr 05:21, Sunrise 07:19, Dhuhr
  11:51 (expected 11:50), Asr 13:55 (expected 13:57), Maghrib 16:21, Isha 18:13.
- Berlin on 21 June (no 18° twilight): Fajr 03:42, Isha 22:35, a seventh of the night from sunrise and sunset.
- Tromsø on 21 June and 21 December: `estimated: true`, valid ordered times, `sky.sunrise` and `sky.sunset` null.
