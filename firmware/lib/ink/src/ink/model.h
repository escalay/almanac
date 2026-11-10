#pragma once
#include <stdint.h>

namespace ink {

enum Prayer : uint8_t { Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha, PRAYER_COUNT };
extern const char *const PRAYER_NAMES[PRAYER_COUNT];

enum class Sky : uint8_t { Clear, Partly, Cloud, Fog, Drizzle, Rain, Snow, Thunder };
const char *skyName(Sky sky);

constexpr int HISTORY_PER_HOUR = 15;
constexpr int HISTORY_SAMPLES = 24 * HISTORY_PER_HOUR;

/** The last 24 hours of room readings, oldest first; count grows until the buffer is full. */
struct History {
  float temp[HISTORY_SAMPLES];
  float humidity[HISTORY_SAMPLES];
  float sound[HISTORY_SAMPLES];
  uint16_t count;
};

/** Everything a screen may draw. Screens read it and never write it. */
struct Model {
  // local clock
  uint16_t minuteOfDay;
  uint8_t second;
  uint32_t tick;  // advances once per animation frame

  // the day, from the almanac API
  bool hasDay;
  char weekday[12];
  uint8_t dayOfMonth;
  char month[12];
  char hijri[28];
  char city[24];
  uint16_t prayer[PRAYER_COUNT];  // minutes after local midnight
  uint16_t tomorrowFajr;
  float moonPhase;  // 0 new, 0.5 full

  bool hasWeather;
  int8_t tempC;
  Sky sky;
  uint8_t windKmh;

  // the room, from the board's own sensors
  bool hasRoom, hasSound;
  float roomTemp, roomHumidity, roomSound;
  const History *history;

  // power
  bool hasBattery, charging;
  uint8_t batteryPercent;
};

struct NextPrayer {
  Prayer which;
  int minutesAway;
};
NextPrayer nextPrayer(const Model &model);

/** A plausible day for previews and for a board that has not fetched anything yet. */
void demoModel(Model &model, History &history, uint16_t minuteOfDay, Sky sky);

}  // namespace ink
