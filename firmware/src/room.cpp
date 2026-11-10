// The room: SHTC3 temperature and humidity, kept as a 24-hour history for the barograph.
#include <Arduino.h>
#include <Wire.h>

#include "app.h"
#include "board.h"

namespace {

constexpr uint8_t SHTC3 = 0x70;
constexpr uint32_t READ_EVERY_MS = 10000;
constexpr uint32_t SAMPLE_EVERY_MS = 3600000UL / ink::HISTORY_PER_HOUR;
constexpr float SILENCE_DB = 26;  // a flat trace on boards without microphones

uint32_t lastRead = 0, lastSample = 0;
bool sampled = false;

void command(uint16_t code) {
  Wire.beginTransmission(SHTC3);
  Wire.write(code >> 8);
  Wire.write(code & 0xFF);
  Wire.endTransmission();
}

bool readShtc3(float &temp, float &humidity) {
  command(0x3517);  // wake
  delay(1);
  command(0x7866);  // measure, temperature first
  delay(15);
  if (Wire.requestFrom(SHTC3, (uint8_t)6) != 6) return false;
  uint8_t d[6];
  for (uint8_t &b : d) b = Wire.read();
  command(0xB098);  // sleep
  temp = -45 + 175 * ((d[0] << 8 | d[1]) / 65536.0f);
  humidity = 100 * ((d[3] << 8 | d[4]) / 65536.0f);
  return true;
}

void pushSample() {
  ink::History &h = app.history;
  if (h.count == ink::HISTORY_SAMPLES) {
    memmove(h.temp, h.temp + 1, sizeof(float) * (ink::HISTORY_SAMPLES - 1));
    memmove(h.humidity, h.humidity + 1, sizeof(float) * (ink::HISTORY_SAMPLES - 1));
    memmove(h.sound, h.sound + 1, sizeof(float) * (ink::HISTORY_SAMPLES - 1));
    h.count--;
  }
  h.temp[h.count] = app.model.roomTemp;
  h.humidity[h.count] = app.model.roomHumidity;
  h.sound[h.count] = app.model.hasSound ? app.soundPeak : SILENCE_DB;
  app.soundPeak = 0;
  h.count++;
}

}  // namespace

void readBattery() {
#ifdef BOARD_HAS_BATTERY
  static uint32_t lastBattery = 0;
  const uint32_t now = millis();
  if (lastBattery && now - lastBattery < 30000) return;
  lastBattery = now ? now : 1;
  const float volts = analogReadMilliVolts(PIN_BATTERY) * BATTERY_DIVIDER / 1000;
  const float level = (volts - 3.0f) / 1.12f * 100;
  const uint8_t percent = level < 0 ? 0 : level > 100 ? 100 : (uint8_t)level;
  // No charge-status pin on this board: a USB host, or a cell held above its resting voltage, means external power.
  const bool charging = Serial.isPlugged() || volts > 4.15f;
  if (!app.model.hasBattery || percent != app.model.batteryPercent || charging != app.model.charging) app.dirty = true;
  app.model.hasBattery = true;
  app.model.batteryPercent = percent;
  app.model.charging = charging;
#endif
}

void roomBegin() {
#ifdef BOARD_HAS_SHTC3
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
#endif
}

void roomTick() {
  if (app.demo) return;
  readBattery();
#ifdef BOARD_HAS_SHTC3
  const uint32_t now = millis();
  if (lastRead && now - lastRead < READ_EVERY_MS) return;
  lastRead = now ? now : 1;
  float temp, humidity;
  if (!readShtc3(temp, humidity)) return;
  if (lroundf(temp * 10) != lroundf(app.model.roomTemp * 10) || lroundf(humidity) != lroundf(app.model.roomHumidity)) {
    app.dirty = true;
  }
  app.model.roomTemp = temp;
  app.model.roomHumidity = humidity;
  app.model.hasRoom = true;
  app.model.history = &app.history;
  if (!sampled || now - lastSample >= SAMPLE_EVERY_MS) {
    sampled = true;
    lastSample = now;
    pushSample();
    app.dirty = true;
  }
#endif
}
