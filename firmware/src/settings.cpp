#include <Preferences.h>
#include <string.h>

#include "app.h"

namespace {
const char *NAMESPACE = "almanac";
const char *DEFAULT_API = "https://almanac.aaho.cloud";
}  // namespace

void settingsLoad(Settings &s) {
  memset(&s, 0, sizeof(s));
  Preferences prefs;
  prefs.begin(NAMESPACE, true);
  prefs.getString("ssid", s.ssid, sizeof(s.ssid));
  prefs.getString("pass", s.pass, sizeof(s.pass));
  if (!prefs.getString("api", s.api, sizeof(s.api))) strlcpy(s.api, DEFAULT_API, sizeof(s.api));
  s.hasPlace = prefs.getBool("hasPlace", false);
  s.lat = prefs.getFloat("lat", 0);
  s.lon = prefs.getFloat("lon", 0);
  prefs.getString("method", s.method, sizeof(s.method));
  prefs.getString("asr", s.asr, sizeof(s.asr));
  if (!prefs.getString("screen", s.screen, sizeof(s.screen))) strlcpy(s.screen, "window", sizeof(s.screen));
  s.cycleSeconds = prefs.getUShort("cycle", 0);
  prefs.end();
}

void settingsSave(const Settings &s) {
  Preferences prefs;
  prefs.begin(NAMESPACE, false);
  prefs.putString("ssid", s.ssid);
  prefs.putString("pass", s.pass);
  prefs.putString("api", s.api);
  prefs.putBool("hasPlace", s.hasPlace);
  prefs.putFloat("lat", s.lat);
  prefs.putFloat("lon", s.lon);
  prefs.putString("method", s.method);
  prefs.putString("asr", s.asr);
  prefs.putString("screen", s.screen);
  prefs.putUShort("cycle", s.cycleSeconds);
  prefs.end();
}
