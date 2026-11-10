#pragma once
#include <stdint.h>

namespace ink {

struct Glyph {
  uint32_t offset;  // first bit in Font::bits
  uint8_t width, height;
  int8_t left;  // ink offset from the pen
  int8_t top;   // ink offset below the cap line
  uint8_t advance;
};

struct Font {
  const uint8_t *bits;
  const Glyph *glyphs;
  const uint16_t *codes;  // sorted code points
  uint16_t count;
  uint8_t capHeight;
};

extern const Font fontClock;      // condensed digits, the barograph clock
extern const Font fontValue;      // readout digits
extern const Font fontSerifTime;  // serif digits, the window clock
extern const Font fontSerifHead;
extern const Font fontSerifBody;
extern const Font fontLabel;  // 5px caps
extern const Font fontMono;

}  // namespace ink
