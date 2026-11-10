#pragma once
#include <stdint.h>

// ST7305 reflective LCD, 400x300 landscape, as wired on the Waveshare ESP32-S3-RLCD-4.2.
constexpr int ST7305_WIDTH = 400;
constexpr int ST7305_HEIGHT = 300;

struct St7305Pins {
  int8_t mosi, sck, dc, cs, rst;
};

void st7305Begin(const St7305Pins &pins);

/** Pushes a full frame: row-major, 1 bit per pixel, MSB first, 1 = ink. */
void st7305Flush(const uint8_t *frame);
