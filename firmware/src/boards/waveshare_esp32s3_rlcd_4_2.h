// Waveshare ESP32-S3-RLCD-4.2: ST7305 400x300 reflective LCD, SHTC3, ES7210 mics, KEY on GPIO18, BOOT on GPIO0.
#pragma once
#include "st7305_rlcd.h"

#define BOARD_ID "waveshare-esp32s3-rlcd-4-2"
constexpr int PANEL_WIDTH = ST7305_WIDTH;
constexpr int PANEL_HEIGHT = ST7305_HEIGHT;
// A frame takes about 20 ms: weather animates, and every change is drawn at once.
constexpr uint32_t PANEL_FRAME_MS = 250;
constexpr int PANEL_REDRAW_MINUTES = 1;
constexpr uint32_t PANEL_MIN_REDRAW_MS = 0;
// Plenty for drawing and Wi-Fi, about a third less current than 240.
constexpr int BOARD_CPU_MHZ = 80;

constexpr int PIN_I2C_SDA = 13;
constexpr int PIN_I2C_SCL = 14;
constexpr int PIN_BUTTON_NEXT = 18;
constexpr int PIN_BUTTON_REFRESH = 0;
#define BOARD_HAS_SHTC3 1

#define BOARD_HAS_ES7210 1
constexpr int PIN_I2S_MCLK = 16;
constexpr int PIN_I2S_BCLK = 9;
constexpr int PIN_I2S_WS = 45;
constexpr int PIN_I2S_DIN = 10;
constexpr int PIN_AMP_ENABLE = 46;

// Battery through a 1:3 divider on ADC1 channel 3.
#define BOARD_HAS_BATTERY 1
constexpr int PIN_BATTERY = 4;
constexpr float BATTERY_DIVIDER = 3;

inline void panelBegin() { st7305Begin({.mosi = 12, .sck = 11, .dc = 5, .cs = 40, .rst = 41}); }
inline bool panelFlush(const uint8_t *frame) {
  st7305Flush(frame);
  return true;
}
