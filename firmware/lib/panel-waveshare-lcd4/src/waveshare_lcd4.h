#pragma once
#include <stdint.h>

// The 480x480 ST7701 RGB panel of the Waveshare ESP32-S3-LCD-4 / ESP32-S3-Touch-LCD-4 (V4 hardware), whose reset and
// power lines sit behind the board's CH32V003 helper on I2C. Needs PSRAM for the frame buffer.
constexpr int WAVESHARE_LCD4_WIDTH = 480;
constexpr int WAVESHARE_LCD4_HEIGHT = 480;

bool waveshareLcd4Begin();

/** Shows a full frame (row-major, 1 bit per pixel, MSB first, 1 = ink) as dark ink on a paper-coloured ground. */
void waveshareLcd4Flush(const uint8_t *frame);
