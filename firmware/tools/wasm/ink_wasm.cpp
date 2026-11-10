// The renderer as a WebAssembly module: the web preview runs the same drawing code as the boards.
#include <stdint.h>
#include <string.h>

#include "ink/screens.h"

namespace {
constexpr int MAX_BYTES = 1024 * 768 / 8;
uint8_t frame[MAX_BYTES];
ink::Model model;
ink::History history;
}  // namespace

extern "C" {

__attribute__((export_name("ink_frame"))) uint8_t *ink_frame() { return frame; }
__attribute__((export_name("ink_screen_count"))) int ink_screen_count() { return ink::SCREEN_COUNT; }
__attribute__((export_name("ink_screen_id"))) const char *ink_screen_id(int index) { return ink::SCREENS[index].id; }
__attribute__((export_name("ink_screen_title"))) const char *ink_screen_title(int index) {
  return ink::SCREENS[index].title;
}

/** Loads the sample day at a time of day and weather; call before ink_set_prayer or ink_render. */
__attribute__((export_name("ink_demo"))) void ink_demo(int minuteOfDay, int sky) {
  ink::demoModel(model, history, minuteOfDay, (ink::Sky)sky);
}

__attribute__((export_name("ink_set_prayer"))) void ink_set_prayer(int which, int minuteOfDay) {
  if (which >= 0 && which < ink::PRAYER_COUNT) model.prayer[which] = minuteOfDay;
}

__attribute__((export_name("ink_set_battery"))) void ink_set_battery(int percent, int charging) {
  model.hasBattery = percent >= 0;
  model.batteryPercent = percent < 0 ? 0 : percent;
  model.charging = charging;
}

/** Draws a screen into the frame (row-major, MSB first, 1 = ink); returns bytes per row, 0 if it does not fit. */
__attribute__((export_name("ink_render"))) int ink_render(int screen, int width, int height, uint32_t tick) {
  const int stride = (width + 7) / 8;
  if (screen < 0 || screen >= ink::SCREEN_COUNT || width < 200 || height < 160 || stride * height > MAX_BYTES) return 0;
  model.tick = tick;
  ink::Canvas canvas(frame, width, height);
  ink::SCREENS[screen].draw(canvas, model);
  return stride;
}

}  // extern "C"
