// Barograph: the room's last 24 hours as a paper chart recorder, with the day's prayers on the time axis.
#include <math.h>
#include <stdio.h>
#include <string.h>

#include "ink/screens.h"

namespace ink {

namespace {

constexpr int MAX_WIDTH = 1024;
constexpr bool INK = true, PAPER = false;

struct Lane {
  int top, bottom;
  float lo, hi;
  float y(float value) const { return bottom - (value - lo) / (hi - lo) * (bottom - top); }
};

struct Chart {
  int x0, x1, y0, y1;
  float pixelsPerHour, middle, radius;
  /** How far left a pivoting pen arm sits at height y: the reason the time lines curve. */
  float arc(float y) const { return (y - middle) * (y - middle) / (2 * radius); }
};

/** Reads the series at a fractional column; false where the recorder has no paper yet. */
bool sampleAt(const float *series, int count, const Chart &chart, float column, float &out) {
  const float hoursAgo = (chart.x1 - chart.x0 - column) / chart.pixelsPerHour;
  const float index = count - 1 - hoursAgo * HISTORY_PER_HOUR;
  if (index < 0 || count == 0) return false;
  const int i = (int)index;
  const float t = index - i;
  out = i + 1 < count ? series[i] * (1 - t) + series[i + 1] * t : series[count - 1];
  return true;
}

void range(const float *series, int count, float &lo, float &hi) {
  lo = hi = series[0];
  for (int i = 1; i < count; i++) {
    if (series[i] < lo) lo = series[i];
    if (series[i] > hi) hi = series[i];
  }
}

void drawTag(Canvas &c, int x, int y, const char *label) {
  const int width = textWidth(fontLabel, label, 1);
  c.fill(x, y, x + width + 8, y + 10, INK);
  c.text(x + 4, y + 3, label, fontLabel, PAPER, Align::Left, 1);
}

void drawScale(Canvas &c, const Chart &chart, const Lane &lane, int step) {
  char text[8];
  for (int value = (int)ceilf((lane.lo + 0.01f) / step) * step; value < lane.hi; value += step) {
    const int y = (int)lroundf(lane.y(value));
    if (y < lane.top + 2 || y > lane.bottom) continue;
    for (int x = chart.x0; x < chart.x1; x += 4) c.set(x, y);
    snprintf(text, sizeof(text), "%d", value);
    c.text(chart.x0 - 5, y - 4, text, fontMono, INK, Align::Right);
  }
}

void upperShort(char *out, const char *word, int letters) {
  int i = 0;
  for (; i < letters && word[i]; i++) out[i] = word[i] >= 'a' && word[i] <= 'z' ? word[i] - 32 : word[i];
  out[i] = 0;
}

void drawHeader(Canvas &c, const Model &m) {
  const int w = c.width();
  char text[48];
  snprintf(text, sizeof(text), "%02d:%02d", m.minuteOfDay / 60 % 24, m.minuteOfDay % 60);
  const int clockWidth = c.text(10, 11, text, fontClock);
  const int rule = 10 + clockWidth + 11;
  c.vline(rule, 11, 72);
  const int left = rule + 11;

  if (m.hasDay) {
    char day[4], month[4];
    upperShort(day, m.weekday, 3);
    upperShort(month, m.month, 3);
    snprintf(text, sizeof(text), "%s %d %s", day, m.dayOfMonth, month);
    c.text(left, 14, text, fontLabel, INK, Align::Left, 1);

    const NextPrayer next = nextPrayer(m);
    char name[12];
    upperShort(name, PRAYER_NAMES[next.which], 11);
    snprintf(text, sizeof(text), "%s %d:%02d", name, next.minutesAway / 60, next.minutesAway % 60);
    const int width = textWidth(fontLabel, text, 1);
    c.fill(w - 10 - width - 9, 10, w - 10, 22, INK);
    c.text(w - 10 - width - 4, 14, text, fontLabel, PAPER, Align::Left, 1);
    drawBattery(c, w - 10 - width - 9 - 8 - 18, 12, m);
  } else {
    drawBattery(c, w - 10 - 18, 12, m);
  }

  struct Readout {
    char value[8];
    const char *unit, *label;
  } readouts[3] = {{"--", "°C", "ROOM"}, {"--", "%", "HUMIDITY"}, {"--", "dB", "SOUND"}};
  if (m.hasRoom) {
    snprintf(readouts[0].value, sizeof(readouts[0].value), "%.1f", m.roomTemp);
    snprintf(readouts[1].value, sizeof(readouts[1].value), "%.0f", m.roomHumidity);
    if (m.hasSound) snprintf(readouts[2].value, sizeof(readouts[2].value), "%.0f", m.roomSound);
  }
  int widths[3], total = 0;
  for (int i = 0; i < 3; i++) {
    const int value = textWidth(fontValue, readouts[i].value) + 3 + textWidth(fontMono, readouts[i].unit);
    const int label = textWidth(fontLabel, readouts[i].label, 1);
    widths[i] = value > label ? value : label;
    total += widths[i];
  }
  const int gap = (w - 10 - left - total) / 2;
  int x = left;
  for (int i = 0; i < 3; i++) {
    const int valueWidth = c.text(x, 32, readouts[i].value, fontValue);
    c.text(x + valueWidth + 3, 32, readouts[i].unit, fontMono);
    c.text(x, 63, readouts[i].label, fontLabel, INK, Align::Left, 1);
    x += widths[i] + gap;
  }

  c.fill(10, 79, w - 10, 80, INK);
  c.hline(10, w - 10, 83);
}

}  // namespace

void drawBarograph(Canvas &c, const Model &m) {
  static float tempY[MAX_WIDTH + 1], humidityY[MAX_WIDTH + 1], amplitude[MAX_WIDTH + 1];
  static bool known[MAX_WIDTH + 1];
  const int w = c.width() > MAX_WIDTH ? MAX_WIDTH : c.width(), h = c.height();
  c.clear();

  Chart chart = {30, w - 10, 92, h - 42, 0, 0, 0};
  const int columns = chart.x1 - chart.x0, span = chart.y1 - chart.y0;
  chart.pixelsPerHour = columns / 24.0f;
  chart.middle = (chart.y0 + chart.y1) / 2.0f;
  chart.radius = 600.0f * span / 166;
  const int ruleA = chart.y0 + span * 58 / 166, ruleB = chart.y0 + span * 112 / 166;
  Lane tempLane = {chart.y0 + 5, ruleA - 5, 18, 24}, humidityLane = {ruleA + 5, ruleB - 5, 35, 60};
  const int soundTop = ruleB + 4, soundBottom = chart.y1 - 4, soundMiddle = (soundTop + soundBottom) / 2;
  const float soundHalf = (soundBottom - soundTop) / 2.0f - 2;

  const History *history = m.history;
  const int count = history ? history->count : 0;
  if (count) {
    float lo, hi;
    range(history->temp, count, lo, hi);
    tempLane.lo = floorf(lo) - 1;
    tempLane.hi = ceilf(hi) + 1;
    range(history->humidity, count, lo, hi);
    humidityLane.lo = floorf(lo / 5) * 5 - 5;
    humidityLane.hi = ceilf(hi / 5) * 5 + 5;
  }
  for (int i = 0; i <= columns; i++) {
    float t, hum, sound;
    known[i] = count && sampleAt(history->temp, count, chart, i, t) &&
               sampleAt(history->humidity, count, chart, i, hum) && sampleAt(history->sound, count, chart, i, sound);
    if (!known[i]) continue;
    tempY[i] = tempLane.y(t);
    humidityY[i] = humidityLane.y(hum);
    float a = (sound - 26) / 40 * soundHalf;
    amplitude[i] = a < 1 ? 1 : a > soundHalf ? soundHalf : a;
  }

  const float nowHour = m.minuteOfDay / 60.0f;
  const auto hourAtColumn = [&](float column) {
    return fmodf(nowHour - (columns - column) / chart.pixelsPerHour + 48, 24);
  };

  c.clip(chart.x0, chart.y0, chart.x1, chart.y1);
  drawScale(c, chart, tempLane, tempLane.hi - tempLane.lo > 8 ? 4 : 2);
  drawScale(c, chart, humidityLane, 10);

  // Curved time grid every three hours.
  const float sinceMark = fmodf(nowHour, 3);
  for (int j = 0; j < 8; j++) {
    const float baseX = chart.x1 - (sinceMark + 3 * j) * chart.pixelsPerHour;
    for (int y = chart.y0; y <= chart.y1; y += 3) c.set((int)lroundf(baseX - chart.arc(y)), y);
  }

  // Humidity: a stippled area under a fine line.
  for (int y = humidityLane.top - 6; y <= humidityLane.bottom; y++) {
    for (int x = chart.x0; x < chart.x1; x++) {
      const int i = (int)lroundf(x - chart.x0 + chart.arc(y));
      if (i < 0 || i > columns || !known[i]) continue;
      if (y > humidityY[i] + 1 && y % 2 == 0 && x % 2 == (y / 2) % 2) c.set(x, y);
    }
  }
  // Sound: a mirrored seismograph trace.
  for (int y = soundTop; y <= soundBottom; y++) {
    for (int x = chart.x0; x < chart.x1; x++) {
      const int i = (int)lroundf(x - chart.x0 + chart.arc(y));
      if (i < 0 || i > columns || !known[i]) continue;
      if (fabsf((float)(y - soundMiddle)) <= amplitude[i]) c.set(x, y);
    }
  }
  for (int i = 1; i <= columns; i++) {
    if (!known[i] || !known[i - 1]) continue;
    c.line(chart.x0 + i - 1 - chart.arc(humidityY[i - 1]), humidityY[i - 1], chart.x0 + i - chart.arc(humidityY[i]),
           humidityY[i]);
    c.line(chart.x0 + i - 1 - chart.arc(tempY[i - 1]), tempY[i - 1], chart.x0 + i - chart.arc(tempY[i]), tempY[i], INK,
           2);
  }

  // Mark the day's high and low on the temperature trace.
  int highest = -1, lowest = -1;
  for (int i = columns / 4; i < columns - 20; i++) {
    if (!known[i]) continue;
    if (highest < 0 || tempY[i] < tempY[highest]) highest = i;
    if (lowest < 0 || tempY[i] > tempY[lowest]) lowest = i;
  }
  if (highest >= 0 && lowest != highest) {
    for (int pass = 0; pass < 2; pass++) {
      const int i = pass ? lowest : highest;
      const float x = chart.x0 + i - chart.arc(tempY[i]), y = tempY[i];
      c.disc(x, y, 3, PAPER);
      c.circle(x, y, 3, INK, 1);
      char label[8];
      snprintf(label, sizeof(label), "%.1f", tempLane.lo + (tempLane.bottom - y) / (tempLane.bottom - tempLane.top) *
                                                                (tempLane.hi - tempLane.lo));
      const int width = textWidth(fontMono, label);
      const int labelY = pass ? (int)y + 7 : (int)y - 15;
      c.fill((int)x - width / 2 - 2, labelY - 1, (int)x + width / 2 + 2, labelY + 8, PAPER);
      c.text((int)x, labelY, label, fontMono, INK, Align::Center);
    }
  }
  c.unclip();

  c.frame(chart.x0, chart.y0, chart.x1, chart.y1);
  c.hline(chart.x0, chart.x1, ruleA);
  c.hline(chart.x0, chart.x1, ruleB);
  drawTag(c, chart.x0, chart.y0, "TEMP °C");
  drawTag(c, chart.x0, ruleA, "HUMIDITY %");
  drawTag(c, chart.x0, ruleB, "SOUND dB");

  // Hour ticks along the top, hour labels along the bottom.
  for (int k = 0; k < 25; k++) {
    const int x = (int)lroundf(chart.x1 - (fmodf(nowHour, 1) + k) * chart.pixelsPerHour - chart.arc(chart.y0));
    if (x > chart.x0 && x < chart.x1) c.vline(x, chart.y0, chart.y0 + 2);
  }
  char text[8];
  for (int j = 0; j < 8; j++) {
    const int x = (int)lroundf(chart.x1 - (sinceMark + 3 * j) * chart.pixelsPerHour - chart.arc(chart.y1));
    if (x <= chart.x0 + 8) continue;
    snprintf(text, sizeof(text), "%02d", (((int)(nowHour / 3) * 3 - 3 * j) % 24 + 24) % 24);
    c.text(x, chart.y1 + 26, text, fontMono, INK, Align::Center);
  }

  // Day and night band, with the five prayers marked on the same axis.
  const float rise = m.hasDay ? m.prayer[Sunrise] / 60.0f : 7, set = m.hasDay ? m.prayer[Maghrib] / 60.0f : 18;
  c.frame(chart.x0, chart.y1 + 3, chart.x1, chart.y1 + 7);
  for (int x = chart.x0; x < chart.x1; x++) {
    const float hour = hourAtColumn(x - chart.x0 + chart.arc(chart.y1));
    if (hour < rise || hour > set) c.vline(x, chart.y1 + 3, chart.y1 + 7);
  }
  if (m.hasDay) {
    for (int k = 0; k < PRAYER_COUNT; k++) {
      if (k == Sunrise) continue;
      const float ago = fmodf(nowHour - m.prayer[k] / 60.0f + 24, 24);
      const int x = (int)lroundf(chart.x1 - ago * chart.pixelsPerHour - chart.arc(chart.y1));
      c.triangle(x, chart.y1 + 9, x - 3, chart.y1 + 13, x + 3, chart.y1 + 13);
      upperShort(text, PRAYER_NAMES[k], 3);
      c.text(x, chart.y1 + 16, text, fontLabel, INK, Align::Center);
    }
  }

  // Pens resting on "now".
  if (count && known[columns]) {
    const float pens[] = {tempY[columns], humidityY[columns], (float)soundMiddle};
    for (float y : pens) {
      c.triangle(chart.x1 + 2, y, chart.x1 + 8, y - 4, chart.x1 + 8, y + 4);
    }
  }

  drawHeader(c, m);
}

}  // namespace ink
