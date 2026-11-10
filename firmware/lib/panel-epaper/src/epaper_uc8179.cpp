#include "epaper_uc8179.h"

#include <Arduino.h>
#include <SPI.h>

namespace {

constexpr int FULL_REFRESH_EVERY = 30;
constexpr uint32_t BUSY_TIMEOUT_MS = 10000;

EpaperConfig panel;
int drawsSinceFull = -1;  // -1: nothing on the glass yet

void command(uint8_t reg) {
  digitalWrite(panel.dc, LOW);
  digitalWrite(panel.cs, LOW);
  SPI.transfer(reg);
  digitalWrite(panel.cs, HIGH);
}

void data(uint8_t value) {
  digitalWrite(panel.dc, HIGH);
  digitalWrite(panel.cs, LOW);
  SPI.transfer(value);
  digitalWrite(panel.cs, HIGH);
}

template <size_t N>
void command(uint8_t reg, const uint8_t (&params)[N]) {
  command(reg);
  for (uint8_t param : params) data(param);
}

/** `frame`, or `fill` in every byte when null, into one of the controller's two picture memories. */
void picture(uint8_t reg, const uint8_t *frame, uint8_t fill = 0x00) {
  const size_t rowBytes = (panel.width + 7) / 8;
  static uint8_t row[128];
  command(reg);
  digitalWrite(panel.dc, HIGH);
  digitalWrite(panel.cs, LOW);
  for (int y = 0; y < panel.height; y++) {
    if (frame) memcpy(row, frame + y * rowBytes, rowBytes);
    else memset(row, fill, rowBytes);
    SPI.writeBytes(row, rowBytes);
  }
  digitalWrite(panel.cs, HIGH);
}

/** BUSY is low while the controller works. The wait is bounded so a missing panel cannot hang the board. */
bool waitIdle() {
  const uint32_t started = millis();
  while (digitalRead(panel.busy) == LOW) {
    if (millis() - started > BUSY_TIMEOUT_MS) return false;
    delay(5);
  }
  return true;
}

void reset() {
  digitalWrite(panel.rst, LOW);
  delay(10);
  digitalWrite(panel.rst, HIGH);
  delay(10);
}

bool powerOn() {
  command(0x04);
  delay(100);
  return waitIdle();
}

bool wakeForFullRefresh() {
  reset();
  command(0x01, {0x07, 0x07, 0x3F, 0x3F});  // gate ±20 V, source ±15 V
  if (panel.boosterSoftStart) command(0x06, {0x17, 0x17, 0x28, 0x17});
  if (!powerOn()) return false;
  command(0x00, {0x1F});  // black and white, waveform from the panel's own memory
  command(0x61, {(uint8_t)(panel.width >> 8), (uint8_t)panel.width, (uint8_t)(panel.height >> 8), (uint8_t)panel.height});
  command(0x15, {0x00});
  command(0x50, {0x10, 0x07});
  command(0x60, {0x22});
  return true;
}

bool wakeForPartialRefresh() {
  reset();
  command(0x00, {0x1F});
  if (!powerOn()) return false;
  command(0xE0, {0x02});
  command(0xE5, {0x6E});
  return true;
}

bool refresh() {
  command(0x12);
  delay(1);  // the controller needs 200 µs before BUSY means anything
  return waitIdle();
}

/** `responding` false skips the wait for power-off: a panel that just timed out would only time out again. */
void sleep(bool responding) {
  command(0x50, {0xF7});
  command(0x02);
  if (responding) waitIdle();
  delay(100);
  command(0x07, {0xA5});
}

bool drawFull(const uint8_t *frame) {
  if (!wakeForFullRefresh()) return false;
  // The "old" picture: all ones is the base Good Display's sample sets before in-place refreshes
  picture(0x10, nullptr, panel.partial ? 0xFF : 0x00);
  picture(0x13, frame);
  return refresh();
}

bool drawInPlace(const uint8_t *frame) {
  if (!wakeForPartialRefresh()) return false;
  const uint16_t lastX = panel.width - 1, lastY = panel.height - 1;
  command(0x50, {0xA9, 0x07});
  command(0x91);  // partial mode, window = the whole panel
  // End bytes are one less than the last column and row, exactly as Good Display's sample sends them
  command(0x90, {0, 0, (uint8_t)(lastX >> 8), (uint8_t)((lastX & 0xFF) - 1), 0, 0, (uint8_t)(lastY >> 8), (uint8_t)((lastY & 0xFF) - 1), 0x01});
  picture(0x13, frame);
  return refresh();
}

}  // namespace

void epaperBegin(const EpaperConfig &config) {
  panel = config;
  pinMode(panel.busy, INPUT);
  for (int8_t pin : {panel.rst, panel.dc, panel.cs}) pinMode(pin, OUTPUT);
  digitalWrite(panel.cs, HIGH);
  // No MISO and no hardware CS: the panel is write-only and on some boards those pins are buttons
  SPI.begin(panel.sck, -1, panel.mosi, -1);
  SPI.beginTransaction(SPISettings(10000000, MSBFIRST, SPI_MODE0));
}

bool epaperFlush(const uint8_t *frame) {
  const bool inPlace = panel.partial && drawsSinceFull >= 0 && drawsSinceFull < FULL_REFRESH_EVERY;
  const bool shown = inPlace ? drawInPlace(frame) : drawFull(frame);
  sleep(shown);
  // A failed draw leaves the glass in an unknown state: start over with a full refresh next time
  drawsSinceFull = !shown ? -1 : inPlace ? drawsSinceFull + 1 : 0;
  return shown;
}
