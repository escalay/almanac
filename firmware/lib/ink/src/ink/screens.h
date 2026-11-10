#pragma once
#include "ink/canvas.h"
#include "ink/model.h"

namespace ink {

struct Screen {
  const char *id;
  const char *title;
  void (*draw)(Canvas &canvas, const Model &model);
  bool animates;  // wants a redraw every frame while it is showing weather in motion
};

extern const Screen SCREENS[];
extern const int SCREEN_COUNT;
const Screen *findScreen(const char *id);

void drawWindow(Canvas &canvas, const Model &model);
void drawBarograph(Canvas &canvas, const Model &model);

/** An 18x9 battery: the fill shows the charge, a bolt means external power. Draws nothing without a battery. */
void drawBattery(Canvas &canvas, int x, int y, const Model &model, bool ink = true);

/** A plain card for states with nothing to show yet: a heading and a few lines. */
void drawNotice(Canvas &canvas, const char *heading, const char *const *lines, int count);

}  // namespace ink
