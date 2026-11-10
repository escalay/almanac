#pragma once
#include <stdint.h>

#include "ink/font.h"

namespace ink {

enum class Align : uint8_t { Left, Center, Right };

/** A 1-bit drawing surface over caller-owned memory: row-major, MSB first, 1 = ink. */
class Canvas {
 public:
  Canvas(uint8_t *bits, int width, int height) : bits_(bits), w_(width), h_(height) { unclip(); }

  int width() const { return w_; }
  int height() const { return h_; }
  int stride() const { return (w_ + 7) / 8; }
  const uint8_t *bits() const { return bits_; }

  void clear(bool ink = false);
  void clip(int x0, int y0, int x1, int y1);
  void unclip();

  void set(int x, int y, bool ink = true);
  bool get(int x, int y) const;
  void invert(int x, int y);

  void hline(int x0, int x1, int y, bool ink = true);
  void vline(int x, int y0, int y1, bool ink = true);
  void fill(int x0, int y0, int x1, int y1, bool ink = true);
  void frame(int x0, int y0, int x1, int y1, bool ink = true);
  void line(float x0, float y0, float x1, float y1, bool ink = true, int thickness = 1);
  void disc(float cx, float cy, float r, bool ink = true);
  void circle(float cx, float cy, float r, bool ink = true, float thickness = 1);
  void triangle(float x0, float y0, float x1, float y1, float x2, float y2, bool ink = true);
  void capsule(float x0, float y0, float x1, float y1, bool ink = true);

  /** Draws UTF-8 text with its cap line at y; x is the left, centre or right ink edge. Returns the ink width. */
  int text(int x, int y, const char *utf8, const Font &font, bool ink = true, Align align = Align::Left,
           int tracking = 0);

 private:
  uint8_t *bits_;
  int w_, h_;
  int cx0_, cy0_, cx1_, cy1_;
};

int textWidth(const Font &font, const char *utf8, int tracking = 0);

}  // namespace ink
