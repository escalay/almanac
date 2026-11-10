#pragma once
#include <stdint.h>

// Black-and-white e-paper panels on the UC8179 command set: Good Display GDEY075T7 (800x480, the Seeed XIAO 7.5"
// kit) and Waveshare 5.83" V2 (648x480).
struct EpaperConfig {
  int16_t width, height;
  int8_t sck, mosi, cs, dc, rst, busy;
  /** Extra booster soft-start step the GDEY075T7 wants. */
  bool boosterSoftStart;
  /** Redraw in place without the black-white flash, with a full refresh every `FULL_REFRESH_EVERY` draws. */
  bool partial;
};

void epaperBegin(const EpaperConfig &config);

/**
 * Shows a full frame (row-major, 1 bit per pixel, MSB first, 1 = ink) and puts the panel back to sleep. Blocks for
 * the refresh: about half a second in place, several seconds for a full one. False when the panel did not go idle within 10 s (not connected, or wrong pins).
 */
bool epaperFlush(const uint8_t *frame);
