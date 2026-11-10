// Composition root: pump inputs, update the store, draw the current screen when something changed.
#include <Arduino.h>
#include <time.h>

#include "app.h"
#include "board.h"
#include "ink/screens.h"

App app;

namespace {

uint8_t frame[(PANEL_WIDTH + 7) / 8 * PANEL_HEIGHT];
ink::Canvas canvas(frame, PANEL_WIDTH, PANEL_HEIGHT);
uint32_t lastFrame = 0, lastCycle = 0, lastFlush = 0;
int drawnMinute = -1;

void updateClock() {
  if (app.demo || !app.clockValid) return;
  const time_t local = time(nullptr) + app.utcOffsetSeconds;
  app.model.minuteOfDay = (local % 86400) / 60;
  app.model.second = local % 60;
}

bool pressed(int pin, bool &held) {
  if (pin < 0) return false;
  const bool down = digitalRead(pin) == LOW;
  const bool edge = down && !held;
  held = down;
  return edge;
}

void nextScreen() {
  const ink::Screen *current = ink::findScreen(app.settings.screen);
  const int index = current ? (int)(current - ink::SCREENS) : 0;
  strlcpy(app.settings.screen, ink::SCREENS[(index + 1) % ink::SCREEN_COUNT].id, sizeof(app.settings.screen));
  app.dirty = true;
}

void pollButtons() {
  static bool nextHeld = false, refreshHeld = false;
  static uint32_t lastPoll = 0;
  if (millis() - lastPoll < 30) return;
  lastPoll = millis();
  if (pressed(PIN_BUTTON_NEXT, nextHeld)) {
    nextScreen();
    settingsSave(app.settings);
  }
  if (pressed(PIN_BUTTON_REFRESH, refreshHeld)) netRefreshSoon();
}

bool weatherMoves() {
  const ink::Sky sky = app.model.sky;
  return app.model.hasWeather &&
         (sky == ink::Sky::Snow || sky == ink::Sky::Rain || sky == ink::Sky::Drizzle || sky == ink::Sky::Thunder);
}

void draw() {
  if (!app.clockValid && !app.demo) {
    const bool configured = app.settings.ssid[0];
    const char *lines[] = {
        configured ? "Joining Wi-Fi and loading today..." : "Plug into a computer and open the setup page",
        configured ? app.settings.ssid : "to choose Wi-Fi and a screen.",
        app.lastError,
    };
    ink::drawNotice(canvas, configured ? "One moment" : "Set me up", lines, app.lastError[0] ? 3 : 2);
  } else {
    const ink::Screen *screen = ink::findScreen(app.settings.screen);
    (screen ? screen : &ink::SCREENS[0])->draw(canvas, app.model);
  }
  if (!panelFlush(frame)) strlcpy(app.lastError, "The panel did not respond.", sizeof(app.lastError));
  lastFlush = millis() ? millis() : 1;
}

}  // namespace

void setup() {
  Serial.setRxBufferSize(1024);  // before begin: a UART ignores it afterwards
  Serial.begin(115200);
  for (int pin : {PIN_BUTTON_NEXT, PIN_BUTTON_REFRESH})
    if (pin >= 0) pinMode(pin, INPUT_PULLUP);
  settingsLoad(app.settings);
  app.netState = "off";
  app.dirty = true;
  panelBegin();
  roomBegin();
  soundBegin();
  if (BOARD_CPU_MHZ) setCpuFrequencyMhz(BOARD_CPU_MHZ);
  netBegin();
}

void loop() {
  consoleTick();
  pollButtons();
  roomTick();
  soundTick();
  netTick();
  updateClock();

  const uint32_t now = millis();
  if (app.settings.cycleSeconds && now - lastCycle >= app.settings.cycleSeconds * 1000UL) {
    lastCycle = now;
    nextScreen();
  }
  const ink::Screen *screen = ink::findScreen(app.settings.screen);
  const bool animating = PANEL_FRAME_MS && screen && screen->animates && weatherMoves() && now - lastFrame >= PANEL_FRAME_MS;
  // Slow panels show the minute only every few, and make other changes wait out the panel's rest time
  const bool minuteDue = app.model.minuteOfDay != drawnMinute && (drawnMinute < 0 || app.model.minuteOfDay % PANEL_REDRAW_MINUTES == 0);
  const bool changeDue = app.dirty && (!lastFlush || now - lastFlush >= PANEL_MIN_REDRAW_MS);
  if (changeDue || animating || minuteDue) {
    if (animating) app.model.tick++;
    app.dirty = false;
    drawnMinute = app.model.minuteOfDay;
    lastFrame = now;
    draw();
  }
  delay(5);
}
