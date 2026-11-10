#include "ink/canvas.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

namespace ink {

namespace {

template <typename T>
void swapValues(T &a, T &b) {
  T t = a;
  a = b;
  b = t;
}

uint16_t nextCode(const char *&s) {
  const uint8_t c = (uint8_t)*s++;
  if (c < 0x80) return c;
  if ((c & 0xE0) == 0xC0 && *s) return ((c & 0x1F) << 6) | ((uint8_t)*s++ & 0x3F);
  if ((c & 0xF0) == 0xE0 && s[0] && s[1]) {
    const uint16_t code = ((c & 0x0F) << 12) | (((uint8_t)s[0] & 0x3F) << 6) | ((uint8_t)s[1] & 0x3F);
    s += 2;
    return code;
  }
  return '?';
}

const Glyph *findGlyph(const Font &font, uint16_t code) {
  int lo = 0, hi = font.count - 1;
  while (lo <= hi) {
    const int mid = (lo + hi) / 2;
    if (font.codes[mid] == code) return &font.glyphs[mid];
    if (font.codes[mid] < code) lo = mid + 1;
    else hi = mid - 1;
  }
  return nullptr;
}

}  // namespace

void Canvas::clear(bool ink) { memset(bits_, ink ? 0xFF : 0x00, (size_t)stride() * h_); }

void Canvas::clip(int x0, int y0, int x1, int y1) {
  cx0_ = x0 < 0 ? 0 : x0;
  cy0_ = y0 < 0 ? 0 : y0;
  cx1_ = x1 >= w_ ? w_ - 1 : x1;
  cy1_ = y1 >= h_ ? h_ - 1 : y1;
}

void Canvas::unclip() {
  cx0_ = cy0_ = 0;
  cx1_ = w_ - 1;
  cy1_ = h_ - 1;
}

void Canvas::set(int x, int y, bool ink) {
  if (x < cx0_ || x > cx1_ || y < cy0_ || y > cy1_) return;
  uint8_t &byte = bits_[y * stride() + (x >> 3)];
  const uint8_t mask = 0x80 >> (x & 7);
  if (ink) byte |= mask;
  else byte &= ~mask;
}

bool Canvas::get(int x, int y) const {
  if (x < 0 || x >= w_ || y < 0 || y >= h_) return false;
  return bits_[y * stride() + (x >> 3)] & (0x80 >> (x & 7));
}

void Canvas::invert(int x, int y) { set(x, y, !get(x, y)); }

void Canvas::hline(int x0, int x1, int y, bool ink) {
  if (x0 > x1) swapValues(x0, x1);
  if (y < cy0_ || y > cy1_) return;
  if (x0 < cx0_) x0 = cx0_;
  if (x1 > cx1_) x1 = cx1_;
  for (int x = x0; x <= x1; x++) set(x, y, ink);
}

void Canvas::vline(int x, int y0, int y1, bool ink) {
  if (y0 > y1) swapValues(y0, y1);
  if (y0 < cy0_) y0 = cy0_;
  if (y1 > cy1_) y1 = cy1_;
  for (int y = y0; y <= y1; y++) set(x, y, ink);
}

void Canvas::fill(int x0, int y0, int x1, int y1, bool ink) {
  if (y0 > y1) swapValues(y0, y1);
  for (int y = y0; y <= y1; y++) hline(x0, x1, y, ink);
}

void Canvas::frame(int x0, int y0, int x1, int y1, bool ink) {
  hline(x0, x1, y0, ink);
  hline(x0, x1, y1, ink);
  vline(x0, y0, y1, ink);
  vline(x1, y0, y1, ink);
}

void Canvas::line(float fx0, float fy0, float fx1, float fy1, bool ink, int thickness) {
  int x0 = (int)lroundf(fx0), y0 = (int)lroundf(fy0);
  const int x1 = (int)lroundf(fx1), y1 = (int)lroundf(fy1);
  const int dx = abs(x1 - x0), dy = -abs(y1 - y0);
  const int stepX = x0 < x1 ? 1 : -1, stepY = y0 < y1 ? 1 : -1;
  int error = dx + dy;
  for (;;) {
    for (int oy = 0; oy < thickness; oy++)
      for (int ox = 0; ox < thickness; ox++) set(x0 + ox, y0 + oy, ink);
    if (x0 == x1 && y0 == y1) break;
    const int doubled = 2 * error;
    if (doubled >= dy) {
      error += dy;
      x0 += stepX;
    }
    if (doubled <= dx) {
      error += dx;
      y0 += stepY;
    }
  }
}

void Canvas::disc(float cx, float cy, float r, bool ink) {
  if (r < 0) return;
  for (int y = (int)ceilf(cy - r); y <= (int)floorf(cy + r); y++) {
    const float half = sqrtf(r * r - (y - cy) * (y - cy));
    hline((int)lroundf(cx - half), (int)lroundf(cx + half), y, ink);
  }
}

void Canvas::circle(float cx, float cy, float r, bool ink, float thickness) {
  const float outer = r + thickness / 2, inner = r - thickness / 2;
  for (int y = (int)floorf(cy - outer); y <= (int)ceilf(cy + outer); y++) {
    for (int x = (int)floorf(cx - outer); x <= (int)ceilf(cx + outer); x++) {
      const float d = sqrtf((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (d <= outer && d >= inner) set(x, y, ink);
    }
  }
}

void Canvas::triangle(float x0, float y0, float x1, float y1, float x2, float y2, bool ink) {
  if (y0 > y1) { swapValues(x0, x1); swapValues(y0, y1); }
  if (y1 > y2) { swapValues(x1, x2); swapValues(y1, y2); }
  if (y0 > y1) { swapValues(x0, x1); swapValues(y0, y1); }
  for (int y = (int)ceilf(y0); y <= (int)floorf(y2); y++) {
    const float longEdge = y2 == y0 ? x0 : x0 + (x2 - x0) * (y - y0) / (y2 - y0);
    float shortEdge;
    if (y < y1) shortEdge = y1 == y0 ? x1 : x0 + (x1 - x0) * (y - y0) / (y1 - y0);
    else shortEdge = y2 == y1 ? x1 : x1 + (x2 - x1) * (y - y1) / (y2 - y1);
    hline((int)lroundf(longEdge), (int)lroundf(shortEdge), y, ink);
  }
}

void Canvas::capsule(float x0, float y0, float x1, float y1, bool ink) {
  const float r = (y1 - y0) / 2, cy = (y0 + y1) / 2;
  if (x1 - x0 < 2 * r) {
    disc((x0 + x1) / 2, cy, (x1 - x0) / 2, ink);
    return;
  }
  fill((int)lroundf(x0 + r), (int)lroundf(y0), (int)lroundf(x1 - r), (int)lroundf(y1), ink);
  disc(x0 + r, cy, r, ink);
  disc(x1 - r, cy, r, ink);
}

int textWidth(const Font &font, const char *utf8, int tracking) {
  int pen = 0, left = 0, right = 0;
  bool first = true;
  while (*utf8) {
    const Glyph *g = findGlyph(font, nextCode(utf8));
    if (!g) continue;
    if (g->width) {
      if (first) left = pen + g->left;
      first = false;
      right = pen + g->left + g->width;
    }
    pen += g->advance + tracking;
  }
  return first ? 0 : right - left;
}

int Canvas::text(int x, int y, const char *utf8, const Font &font, bool ink, Align align, int tracking) {
  const int width = textWidth(font, utf8, tracking);
  if (align == Align::Center) x -= width / 2;
  else if (align == Align::Right) x -= width;
  int pen = 0;
  bool first = true;
  while (*utf8) {
    const Glyph *g = findGlyph(font, nextCode(utf8));
    if (!g) continue;
    if (g->width && first) {
      pen = -g->left;
      first = false;
    }
    uint32_t bit = g->offset;
    for (int gy = 0; gy < g->height; gy++) {
      for (int gx = 0; gx < g->width; gx++, bit++) {
        if (font.bits[bit >> 3] & (0x80 >> (bit & 7))) set(x + pen + g->left + gx, y + g->top + gy, ink);
      }
    }
    pen += g->advance + tracking;
  }
  return width;
}

}  // namespace ink
