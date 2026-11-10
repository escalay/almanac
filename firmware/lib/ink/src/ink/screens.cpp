#include "ink/screens.h"

#include <string.h>

namespace ink {

const Screen SCREENS[] = {
    {"window", "The window", drawWindow, true},
    {"barograph", "Barograph", drawBarograph, false},
};
const int SCREEN_COUNT = sizeof(SCREENS) / sizeof(SCREENS[0]);

const Screen *findScreen(const char *id) {
  for (const Screen &screen : SCREENS) {
    if (strcmp(screen.id, id) == 0) return &screen;
  }
  return nullptr;
}

void drawBattery(Canvas &c, int x, int y, const Model &m, bool ink) {
  if (!m.hasBattery) return;
  c.frame(x, y, x + 15, y + 8, ink);
  c.fill(x + 16, y + 2, x + 17, y + 6, ink);
  const int cells = m.batteryPercent >= 95 ? 12 : m.batteryPercent * 12 / 100;
  if (cells > 0) c.fill(x + 2, y + 2, x + 1 + cells, y + 6, ink);
  if (!m.charging) return;
  // The bolt inverts whatever is under it, so it reads on a full and on an empty cell alike.
  static const int8_t BOLT[][2] = {{9, 1}, {8, 2}, {7, 3}, {6, 4}, {7, 4}, {8, 4}, {9, 4}, {8, 5}, {7, 6}, {6, 7}};
  for (const int8_t *p : BOLT) {
    c.invert(x + p[0], y + p[1]);
    c.invert(x + p[0] + 1, y + p[1]);
  }
}

void drawNotice(Canvas &c, const char *heading, const char *const *lines, int count) {
  const int w = c.width(), h = c.height();
  c.clear();
  c.frame(8, 8, w - 9, h - 9);
  c.frame(11, 11, w - 12, h - 12);
  c.text(w / 2, h / 2 - 16 - count * 9, heading, fontSerifHead, true, Align::Center);
  c.hline(w / 2 - 40, w / 2 + 40, h / 2 - count * 9);
  for (int i = 0; i < count; i++) {
    c.text(w / 2, h / 2 - count * 9 + 12 + i * 18, lines[i], fontSerifBody, true, Align::Center);
  }
}

}  // namespace ink
