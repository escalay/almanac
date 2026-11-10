#include "waveshare_lcd4.h"

#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <Wire.h>

namespace {

constexpr int WIDTH = WAVESHARE_LCD4_WIDTH, HEIGHT = WAVESHARE_LCD4_HEIGHT;
constexpr uint16_t PAPER = 0xEF3A, INK = 0x2906;  // RGB565 of the setup page's paper and ink

// CH32V003 helper: an I2C port expander holding the panel's reset and the board's power enable
constexpr int HELPER_SDA = 15, HELPER_SCL = 7;
constexpr uint8_t HELPER_ADDRESS = 0x24, HELPER_DIRECTION = 0x02, HELPER_OUTPUT = 0x03;
constexpr uint8_t TOUCH_RESET = 1 << 1, LCD_RESET = 1 << 3, SYSTEM_ENABLE = 1 << 5;

Arduino_DataBus *bus = new Arduino_SWSPI(GFX_NOT_DEFINED /* DC */, 42 /* CS */, 2 /* SCK */, 1 /* MOSI */, GFX_NOT_DEFINED /* MISO */);
Arduino_ESP32RGBPanel *rgb = new Arduino_ESP32RGBPanel(
    40 /* DE */, 39 /* VSYNC */, 38 /* HSYNC */, 41 /* PCLK */,
    46, 3, 8, 18, 17 /* R0-R4 */,
    14, 13, 12, 11, 10, 9 /* G0-G5 */,
    5, 45, 48, 47, 21 /* B0-B4 */,
    1 /* hsync polarity */, 10 /* front porch */, 8 /* pulse width */, 50 /* back porch */,
    1 /* vsync polarity */, 10 /* front porch */, 8 /* pulse width */, 20 /* back porch */);
Arduino_RGB_Display *gfx = new Arduino_RGB_Display(
    WIDTH, HEIGHT, rgb, 0 /* rotation: the flush below turns the picture itself */, false /* auto flush */,
    bus, GFX_NOT_DEFINED /* RST */, st7701_type1_init_operations, sizeof(st7701_type1_init_operations));

bool helperWrite(uint8_t reg, uint8_t value) {
  for (int attempt = 0; attempt < 5; attempt++) {
    Wire.beginTransmission(HELPER_ADDRESS);
    Wire.write(reg);
    Wire.write(value);
    if (Wire.endTransmission() == 0) return true;
    delay(10 + attempt * 10);
  }
  return false;
}

/** Holds the panel in reset, then releases it with the board's power rail on. */
bool powerPanel() {
  Wire.begin(HELPER_SDA, HELPER_SCL, 400000);
  delay(20);
  if (!helperWrite(HELPER_DIRECTION, 0xFF) || !helperWrite(HELPER_OUTPUT, 0x00)) return false;
  delay(200);
  if (!helperWrite(HELPER_OUTPUT, SYSTEM_ENABLE | LCD_RESET | TOUCH_RESET)) return false;
  delay(200);
  return true;
}

}  // namespace

bool waveshareLcd4Begin() { return powerPanel() && gfx->begin(); }

void waveshareLcd4Flush(const uint8_t *frame) {
  uint16_t *pixels = gfx->getFramebuffer();
  if (!pixels) return;
  // The panel is mounted upside down relative to the board's USB port: draw it turned by 180 degrees
  uint16_t *out = pixels + WIDTH * HEIGHT - 1;
  for (int i = 0; i < WIDTH * HEIGHT; i++, out--) *out = frame[i >> 3] & (0x80 >> (i & 7)) ? INK : PAPER;
  gfx->flush();
}
