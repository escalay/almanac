// Wi-Fi comes up only to fetch: join, GET /api/v1/today (contract: the almanac repo's docs/device-contract.md), set the clock and the day, radio off again.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <WiFi.h>
#include <esp_crt_bundle.h>
#include <esp_http_client.h>
#include <sys/time.h>

#include "app.h"

namespace {

constexpr uint32_t JOIN_TIMEOUT_MS = 25000;
constexpr uint32_t RETRY_MS = 60000;

enum class Net { Off, Joining };
Net state = Net::Off;
uint32_t dueAt = 0, joinStarted = 0;
char body[6144];

void fail(const char *why) {
  strlcpy(app.lastError, why, sizeof(app.lastError));
  app.dirty = true;
}

void radioOff(uint32_t nextInMs) {
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  state = Net::Off;
  app.netState = "off";
  dueAt = millis() + nextInMs;
}

int httpGet(const char *url) {
  esp_http_client_config_t config = {};
  config.url = url;
  config.timeout_ms = 10000;
  if (!strncmp(url, "https://", 8)) config.crt_bundle_attach = esp_crt_bundle_attach;
  esp_http_client_handle_t client = esp_http_client_init(&config);
  if (!client) return -1;
  int status = -1;
  body[0] = 0;
  if (esp_http_client_open(client, 0) == ESP_OK && esp_http_client_fetch_headers(client) >= 0) {
    status = esp_http_client_get_status_code(client);
    int total = 0, got;
    while (total < (int)sizeof(body) - 1 &&
           (got = esp_http_client_read(client, body + total, sizeof(body) - 1 - total)) > 0) {
      total += got;
    }
    body[total] = 0;
  }
  esp_http_client_close(client);
  esp_http_client_cleanup(client);
  return status;
}

uint16_t minutes(const char *hhmm) {
  return hhmm && strlen(hhmm) >= 5 ? atoi(hhmm) * 60 + atoi(hhmm + 3) : 0;
}

ink::Sky skyFrom(const char *condition) {
  static const char *const IDS[] = {"clear", "partly", "cloud", "fog", "drizzle", "rain", "snow", "thunder"};
  for (int i = 0; i < 8; i++) {
    if (!strcmp(condition, IDS[i])) return (ink::Sky)i;
  }
  return ink::Sky::Cloud;
}

/** Applies an /api/v1/today document to the store; returns seconds until the next fetch, 0 if unusable. */
uint32_t applyToday(const char *json) {
  JsonDocument doc;
  if (deserializeJson(doc, json)) return 0;
  const uint32_t now = doc["now"] | 0;
  if (!now || !doc["prayers"].is<JsonObject>()) return 0;

  const timeval tv = {(time_t)now, 0};
  settimeofday(&tv, nullptr);
  app.utcOffsetSeconds = (doc["place"]["utcOffsetMin"] | 0) * 60;
  app.clockValid = true;
  app.lastFetchEpoch = now;

  ink::Model &m = app.model;
  strlcpy(m.city, doc["place"]["city"] | "", sizeof(m.city));
  strlcpy(m.weekday, doc["date"]["weekday"] | "", sizeof(m.weekday));
  static const char *const MONTHS[] = {"January", "February", "March",     "April",   "May",      "June",
                                       "July",    "August",   "September", "October", "November", "December"};
  const char *iso = doc["date"]["gregorian"] | "";  // YYYY-MM-DD
  const int month = strlen(iso) == 10 ? atoi(iso + 5) : 0;
  strlcpy(m.month, month >= 1 && month <= 12 ? MONTHS[month - 1] : "", sizeof(m.month));
  m.dayOfMonth = strlen(iso) == 10 ? atoi(iso + 8) : 0;
  snprintf(m.hijri, sizeof(m.hijri), "%d %s %d", (int)(doc["date"]["hijri"]["day"] | 0),
           (const char *)(doc["date"]["hijri"]["month"] | ""), (int)(doc["date"]["hijri"]["year"] | 0));

  static const char *const KEYS[ink::PRAYER_COUNT] = {"fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"};
  for (int i = 0; i < ink::PRAYER_COUNT; i++) m.prayer[i] = minutes(doc["prayers"][KEYS[i]]["time"] | "");
  m.tomorrowFajr = minutes(doc["prayers"]["tomorrowFajr"]["time"] | "");
  m.moonPhase = doc["sky"]["moon"]["phase"] | 0.0f;
  m.hasDay = true;

  m.hasWeather = doc["weather"].is<JsonObject>();
  if (m.hasWeather) {
    m.tempC = lroundf(doc["weather"]["tempC"] | 0.0f);
    m.sky = skyFrom(doc["weather"]["condition"] | "cloud");
    m.windKmh = doc["weather"]["windKmh"] | 0;
  }

  // Refetch on the API's schedule, and just after local midnight for the new day's times.
  uint32_t wait = doc["refreshAfterS"] | 1800;
  const uint32_t untilMidnight = 86400 - (now + app.utcOffsetSeconds) % 86400 + 60;
  return wait < untilMidnight ? wait : untilMidnight;
}

void fetch() {
  const Settings &s = app.settings;
  char url[256];
  int n = snprintf(url, sizeof(url), "%s/api/v1/today?", s.api);
  if (s.hasPlace) n += snprintf(url + n, sizeof(url) - n, "lat=%.4f&lon=%.4f&", s.lat, s.lon);
  if (s.method[0]) n += snprintf(url + n, sizeof(url) - n, "method=%s&", s.method);
  if (s.asr[0]) n += snprintf(url + n, sizeof(url) - n, "asr=%s&", s.asr);
  url[n - 1] = 0;

  app.netState = "fetching";
  const int status = httpGet(url);
  if (status != 200) {
    char why[48];
    snprintf(why, sizeof(why), status < 0 ? "Could not reach the almanac" : "Almanac answered %d", status);
    fail(why);
    radioOff(RETRY_MS);
    return;
  }
  const uint32_t wait = applyToday(body);
  if (!wait) {
    fail("Almanac reply not understood");
    radioOff(RETRY_MS);
    return;
  }
  app.lastError[0] = 0;
  app.dirty = true;
  radioOff(wait * 1000UL);
}

}  // namespace

void netBegin() { dueAt = millis(); }

bool netIdle() { return state == Net::Off; }

void netRefreshSoon() {
  if (state == Net::Joining) radioOff(0);
  dueAt = millis();
}

void netTick() {
  if (app.demo || !app.settings.ssid[0]) return;
  const uint32_t now = millis();
  if (state == Net::Off) {
    if ((int32_t)(now - dueAt) < 0) return;
    WiFi.mode(WIFI_STA);
    WiFi.begin(app.settings.ssid, app.settings.pass);
    state = Net::Joining;
    app.netState = "joining";
    joinStarted = now;
  } else if (WiFi.status() == WL_CONNECTED) {
    fetch();
  } else if (now - joinStarted > JOIN_TIMEOUT_MS) {
    fail("Could not join Wi-Fi");
    radioOff(RETRY_MS);
  }
}
