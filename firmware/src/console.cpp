// Configuration over USB serial: one JSON object per line in, one per line out.
#include <Arduino.h>
#include <ArduinoJson.h>

#include "app.h"
#include "board.h"
#include "ink/screens.h"

namespace {

char line[512];
size_t length = 0;

void reply(JsonDocument &doc) {
  serializeJson(doc, Serial);
  Serial.println();
}

void fillStatus(JsonDocument &doc) {
  const Settings &s = app.settings;
  doc["ok"] = true;
  doc["fw"] = ALMANAC_FW_VERSION;
  doc["board"] = BOARD_ID;
  doc["panel"][0] = PANEL_WIDTH;
  doc["panel"][1] = PANEL_HEIGHT;
  JsonArray screens = doc["screens"].to<JsonArray>();
  for (int i = 0; i < ink::SCREEN_COUNT; i++) {
    JsonObject screen = screens.add<JsonObject>();
    screen["id"] = ink::SCREENS[i].id;
    screen["title"] = ink::SCREENS[i].title;
  }
  JsonObject config = doc["config"].to<JsonObject>();
  config["ssid"] = s.ssid;  // the password is never sent back
  config["api"] = s.api;
  config["screen"] = s.screen;
  config["cycle"] = s.cycleSeconds;
  config["method"] = s.method;
  config["asr"] = s.asr;
  if (s.hasPlace) {
    config["lat"] = s.lat;
    config["lon"] = s.lon;
  }
  JsonObject state = doc["state"].to<JsonObject>();
  state["net"] = app.netState;
  state["clock"] = app.clockValid;
  state["day"] = app.model.hasDay;
  state["city"] = app.model.city;
  state["lastFetch"] = app.lastFetchEpoch;
  state["demo"] = app.demo;
  state["error"] = app.lastError;
  if (app.model.hasRoom) {
    state["roomTemp"] = serialized(String(app.model.roomTemp, 1));
    state["roomHumidity"] = serialized(String(app.model.roomHumidity, 0));
  }
  if (app.model.hasBattery) {
    state["battery"] = app.model.batteryPercent;
    state["charging"] = app.model.charging;
  }
  if (app.model.hasSound) state["roomSound"] = serialized(String(app.model.roomSound, 1));
}

void copyIfPresent(JsonDocument &in, const char *key, char *out, size_t size) {
  if (in[key].is<const char *>()) strlcpy(out, in[key].as<const char *>(), size);
}

void handle(JsonDocument &in) {
  const char *cmd = in["cmd"] | "";
  Settings &s = app.settings;
  JsonDocument out;
  if (!strcmp(cmd, "status")) {
    fillStatus(out);
  } else if (!strcmp(cmd, "wifi")) {
    copyIfPresent(in, "ssid", s.ssid, sizeof(s.ssid));
    copyIfPresent(in, "pass", s.pass, sizeof(s.pass));
    settingsSave(s);
    netRefreshSoon();
    out["ok"] = true;
  } else if (!strcmp(cmd, "config")) {
    if (in["screen"].is<const char *>() && !ink::findScreen(in["screen"])) {
      out["ok"] = false;
      out["error"] = "unknown screen";
      reply(out);
      return;
    }
    const bool refetch = in["api"].is<const char *>() || in["lat"].is<float>() || in["method"].is<const char *>() ||
                         in["asr"].is<const char *>() || (in["place"] | "") [0];
    copyIfPresent(in, "screen", s.screen, sizeof(s.screen));
    copyIfPresent(in, "api", s.api, sizeof(s.api));
    copyIfPresent(in, "method", s.method, sizeof(s.method));
    copyIfPresent(in, "asr", s.asr, sizeof(s.asr));
    if (in["cycle"].is<int>()) s.cycleSeconds = in["cycle"];
    if (in["lat"].is<float>() && in["lon"].is<float>()) {
      s.lat = in["lat"];
      s.lon = in["lon"];
      s.hasPlace = true;
    }
    if (!strcmp(in["place"] | "", "auto")) s.hasPlace = false;
    settingsSave(s);
    if (refetch) netRefreshSoon();
    app.dirty = true;
    fillStatus(out);
  } else if (!strcmp(cmd, "fetch")) {
    netRefreshSoon();
    out["ok"] = true;
  } else if (!strcmp(cmd, "demo")) {
    app.demo = in["on"] | true;
    if (app.demo) ink::demoModel(app.model, app.history, 14 * 60 + 32, (ink::Sky)(in["sky"] | 0));
    else ESP.restart();
    app.dirty = true;
    out["ok"] = true;
  } else {
    out["ok"] = false;
    out["error"] = "unknown cmd";
  }
  reply(out);
}

}  // namespace

void consoleTick() {
  while (Serial.available()) {
    const char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n') {
      if (length < sizeof(line) - 1) line[length++] = c;
      continue;
    }
    line[length] = 0;
    length = 0;
    if (line[0] != '{') continue;
    JsonDocument in;
    if (deserializeJson(in, line)) {
      Serial.println("{\"ok\":false,\"error\":\"bad json\"}");
      continue;
    }
    handle(in);
  }
}
