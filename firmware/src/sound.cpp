// Room loudness from the microphone ADC (ES7210), duty-cycled: the codec and the I2S clocks run for
// under half a second every LISTEN_EVERY_MS and are powered down in between. No audio is kept.
#include <Arduino.h>
#include <Wire.h>
#include <math.h>

#include "app.h"
#include "board.h"

#ifdef BOARD_HAS_ES7210
#include <ESP_I2S.h>

namespace {

constexpr uint8_t ES7210 = 0x40;
constexpr uint32_t LISTEN_EVERY_MS = 15000;
constexpr int SAMPLE_RATE = 16000;  // MCLK = 256 x 16 kHz = 4.096 MHz
constexpr int SETTLE_FRAMES = SAMPLE_RATE * 200 / 1000;
constexpr int MEASURE_FRAMES = SAMPLE_RATE / 4;
// Uncalibrated: maps the ADC's level (dB below full scale, 30 dB mic gain) onto a room-like scale.
constexpr float DB_OFFSET = 95;

I2SClass i2s;
uint32_t lastListen = 0;

void reg(uint8_t address, uint8_t value) {
  Wire.beginTransmission(ES7210);
  Wire.write(address);
  Wire.write(value);
  Wire.endTransmission();
}

/** Register setup from Espressif's es7210 driver: I2S, 16 bit, 16 kHz at 4.096 MHz, 30 dB gain. */
void micsOn() {
  reg(0x00, 0xFF);  // software reset
  reg(0x00, 0x32);
  reg(0x09, 0x30);  // power-up timing
  reg(0x0A, 0x30);
  reg(0x23, 0x2A);  // high-pass filters
  reg(0x22, 0x0A);
  reg(0x21, 0x2A);
  reg(0x20, 0x0A);
  reg(0x11, 0x60);  // I2S, 16 bit
  reg(0x12, 0x00);  // no TDM: mics 1+2 on the data line
  reg(0x40, 0xC3);  // analog power, VMID
  reg(0x41, 0x70);  // mic bias 2.87 V
  reg(0x42, 0x70);
  for (uint8_t gain = 0x43; gain <= 0x46; gain++) reg(gain, 0x10 | 10);  // 30 dB
  for (uint8_t mic = 0x47; mic <= 0x4A; mic++) reg(mic, 0x08);
  reg(0x07, 0x20);  // oversampling
  reg(0x02, 0xC1);  // clock divider, doubler, DLL
  reg(0x04, 0x01);  // LRCK = MCLK / 256
  reg(0x05, 0x00);
  reg(0x06, 0x04);
  reg(0x4B, 0x0F);  // mic bias, ADC, PGA on
  reg(0x4C, 0x0F);
  reg(0x00, 0x71);
  reg(0x00, 0x41);
}

void micsOff() {
  reg(0x4B, 0xFF);
  reg(0x4C, 0xFF);
  reg(0x06, 0x07);
}

bool listen(float &db) {
  i2s.setPins(PIN_I2S_BCLK, PIN_I2S_WS, -1, PIN_I2S_DIN, PIN_I2S_MCLK);
  if (!i2s.begin(I2S_MODE_STD, SAMPLE_RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO)) return false;
  micsOn();

  static int16_t block[512];  // interleaved left/right
  int skipped = 0, frames = 0;
  double sum = 0, squares = 0;
  const uint32_t deadline = millis() + 1500;
  while (frames < MEASURE_FRAMES && millis() < deadline) {
    const size_t got = i2s.readBytes((char *)block, sizeof(block)) / 4;
    for (size_t i = 0; i < got; i++) {
      if (skipped < SETTLE_FRAMES) {
        skipped++;
        continue;
      }
      const int16_t sample = block[i * 2];
      sum += sample;
      squares += (double)sample * sample;
      frames++;
    }
  }
  micsOff();
  i2s.end();
  if (frames < MEASURE_FRAMES / 2) return false;

  const double mean = sum / frames;
  const double rms = sqrt(squares / frames - mean * mean);
  db = 20 * log10((rms < 1 ? 1 : rms) / 32768.0) + DB_OFFSET;
  return true;
}

}  // namespace

void soundBegin() {
  pinMode(PIN_AMP_ENABLE, OUTPUT);
  digitalWrite(PIN_AMP_ENABLE, LOW);  // speaker amplifier off
  micsOff();
}

void soundTick() {
  if (app.demo) return;
  const uint32_t now = millis();
  if (now < 3000 || (lastListen && now - lastListen < LISTEN_EVERY_MS)) return;
  lastListen = now;
  float db;
  if (!listen(db)) return;
  if (!app.model.hasSound || lroundf(db) != lroundf(app.model.roomSound)) app.dirty = true;
  app.model.roomSound = db;
  app.model.hasSound = true;
  if (db > app.soundPeak) app.soundPeak = db;
}

#else
void soundBegin() {}
void soundTick() {}
#endif
