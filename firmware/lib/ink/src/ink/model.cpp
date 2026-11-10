#include "ink/model.h"

#include <math.h>
#include <string.h>

#include "ink/rng.h"

namespace ink {

const char *const PRAYER_NAMES[PRAYER_COUNT] = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};

const char *skyName(Sky sky) {
  static const char *const NAMES[] = {"clear", "partly cloudy", "cloudy", "fog", "drizzle", "rain", "snow", "thunder"};
  return NAMES[(int)sky];
}

NextPrayer nextPrayer(const Model &model) {
  static const Prayer ORDER[] = {Fajr, Dhuhr, Asr, Maghrib, Isha};
  for (Prayer which : ORDER) {
    if (model.prayer[which] > model.minuteOfDay) return {which, model.prayer[which] - model.minuteOfDay};
  }
  return {Fajr, model.tomorrowFajr + 1440 - model.minuteOfDay};
}

namespace {

float bump(float hour, float at, float amount, float decay) {
  const float since = fmodf(hour - at + 24, 24);
  return since < 8 ? amount * (1 - expf(-since / 0.12f)) * expf(-since / decay) : 0;
}

}  // namespace

void demoModel(Model &model, History &history, uint16_t minuteOfDay, Sky sky) {
  memset(&model, 0, sizeof(model));
  model.minuteOfDay = minuteOfDay;
  model.hasDay = true;
  strcpy(model.weekday, "Tuesday");
  model.dayOfMonth = 10;
  strcpy(model.month, "November");
  strcpy(model.hijri, "29 Jumada I 1448");
  strcpy(model.city, "Berlin");
  const uint16_t prayers[PRAYER_COUNT] = {321, 439, 710, 837, 981, 1093};
  memcpy(model.prayer, prayers, sizeof(prayers));
  model.tomorrowFajr = 323;
  model.moonPhase = 0.93f;
  model.hasWeather = true;
  model.sky = sky;
  model.tempC = sky == Sky::Snow ? -1 : 9;
  model.windKmh = 12;

  Rng rng(11);
  float tempDrift = 0, humidityDrift = 0, burstLevel = 0;
  int burst = 0;
  for (int i = 0; i < HISTORY_SAMPLES; i++) {
    const float hour = fmodf(minuteOfDay / 60.0f - (HISTORY_SAMPLES - 1 - i) / (float)HISTORY_PER_HOUR + 48, 24);
    const float day = sinf(2 * 3.14159265f * (hour - 10) / 24);
    tempDrift = tempDrift * 0.97f + rng.uniform(-0.06f, 0.06f);
    humidityDrift = humidityDrift * 0.95f + rng.uniform(-0.4f, 0.4f);
    history.temp[i] = 20.5f + 1.5f * day + bump(hour, 6.5f, 0.9f, 1.4f) + bump(hour, 17.5f, 0.7f, 2.2f) + tempDrift;
    history.humidity[i] = 46.5f - 4.5f * day + bump(hour, 7.25f, 9, 0.45f) + bump(hour, 19.5f, 5.5f, 0.8f) + humidityDrift;
    const bool quiet = hour < 6.7f || hour > 23.4f;
    float level = quiet ? rng.uniform(28.5f, 30) : rng.uniform(35, 41);
    if (hour >= 7 && hour < 8.4f) level += rng.uniform(8, 14);
    if (hour >= 19 && hour < 22.2f) level += rng.uniform(7, 12);
    if (!quiet && burst == 0 && rng.unit() < 0.07f) {
      burst = rng.range(1, 5);
      burstLevel = rng.uniform(50, 66);
    }
    if (burst) {
      const float loud = burstLevel - rng.uniform(0, 6);
      if (loud > level) level = loud;
      burst--;
    }
    history.sound[i] = level;
  }
  history.count = HISTORY_SAMPLES;
  model.history = &history;
  model.hasRoom = model.hasSound = true;
  model.hasBattery = true;
  model.batteryPercent = 82;
  model.roomTemp = history.temp[HISTORY_SAMPLES - 1];
  model.roomHumidity = history.humidity[HISTORY_SAMPLES - 1];
  model.roomSound = history.sound[HISTORY_SAMPLES - 1];
}

}  // namespace ink
