// The window: a woodcut lake view whose light, weather and caption follow the real day.
#include <math.h>
#include <stdlib.h>
#include <stdio.h>

#include "ink/rng.h"
#include "ink/screens.h"

namespace ink {

namespace {

constexpr float PI = 3.14159265f;
constexpr int MAX_WIDTH = 1024;
constexpr int STRIP_HEIGHT = 72;
constexpr bool INK = true, PAPER = false;

// Ridge lines on the 400x228 design grid; every other size scales from it.
struct Point {
  float x, y;
};
const Point FAR_RANGE[] = {{0, 128},   {40, 112},  {78, 96},   {110, 120}, {150, 82},  {190, 114},
                           {216, 104}, {252, 130}, {300, 140}, {340, 122}, {372, 104}, {400, 118}};
const Point NEAR_RANGE[] = {{0, 152},   {50, 141},  {95, 154},  {140, 160}, {200, 148},
                            {240, 138}, {275, 152}, {320, 162}, {360, 150}, {400, 142}};
const float PINES[][3] = {{24, 206, 150}, {50, 211, 104}, {74, 217, 66}, {8, 202, 84}, {374, 212, 92}, {393, 208, 60}};
const float CLOUDS[][3] = {{222, 62, 0.7f}, {118, 34, 1.0f}, {300, 36, 1.1f}, {52, 60, 0.8f}, {180, 22, 0.9f}};

template <int N>
const Point *segment(const Point (&points)[N], float x) {
  if (x < 0) x = 0;
  if (x > 400) x = 400;
  for (int i = 0; i + 1 < N; i++) {
    if (x <= points[i + 1].x) return &points[i];
  }
  return &points[N - 2];
}

template <int N>
float ridgeAt(const Point (&points)[N], float x) {
  const Point *p = segment(points, x);
  return p[0].y + (p[1].y - p[0].y) * (x - p[0].x) / (p[1].x - p[0].x);
}

/** True where the ridge climbs to the right: the face turned away from the light. */
template <int N>
bool rises(const Point (&points)[N], float x) {
  const Point *p = segment(points, x);
  return p[1].y < p[0].y;
}

struct Scene {
  Canvas &c;
  int width, height, horizon;
  float sx, sy, scale;
  bool night;
};

template <int N>
void traceRidge(float *out, const Point (&points)[N], const Scene &s, uint32_t seed, float jitter) {
  Rng rng(seed);
  float noise[72];
  for (float &n : noise) n = rng.uniform(-jitter, jitter);
  for (int x = 0; x <= s.width; x++) {
    const float designX = x / s.sx;
    const float k = designX / 6;
    const int i = (int)k;
    const float t = k - i;
    out[x] = (ridgeAt(points, designX) + noise[i] * (1 - t) + noise[i + 1] * t) * s.sy;
  }
}

void drawCloud(Canvas &c, float cx, float cy, float size, bool outline) {
  static const float BARS[][4] = {{-26, 0, 30, 9}, {-14, -8, 20, 3}, {-38, 8, 14, 16}};
  for (int grow = 1; grow >= 0; grow--) {
    for (const float *bar : BARS) {
      c.capsule(cx + bar[0] * size - grow, cy + bar[1] * size - grow, cx + bar[2] * size + grow,
                cy + bar[3] * size + grow, grow ? outline : !outline);
    }
  }
}

void drawPine(Canvas &c, float x, float base, float height, int ox, int oy, bool ink) {
  Rng rng((uint32_t)(x * 7 + 13));
  const float top = base - height;
  c.line(x + ox, top + oy, x + ox, base + oy, ink, 2);
  const int tiers = height / 9 > 4 ? (int)(height / 9) : 4;
  const float step = height * 0.82f / tiers;
  for (int k = 0; k < tiers; k++) {
    const float y = top + k * step + oy;
    const float half = 3 + (k + 1) * height * 0.028f + rng.uniform(-1, 1.5f);
    const float droop = step * 1.55f;
    c.triangle(x + ox, y - 2, x + ox - half, y + droop, x + ox + 1, y + droop - 3, ink);
    c.triangle(x + ox, y - 2, x + ox + half + 1, y + droop, x + ox, y + droop - 3, ink);
  }
}

void drawPineSnow(Canvas &c, float x, float base, float height) {
  Rng rng((uint32_t)(x * 7 + 13));
  const float top = base - height;
  const int tiers = height / 9 > 4 ? (int)(height / 9) : 4;
  const float step = height * 0.82f / tiers;
  for (int k = 0; k < tiers; k++) {
    const float y = top + k * step;
    const float half = 3 + (k + 1) * height * 0.028f + rng.uniform(-1, 1.5f);
    c.line(x - 1, y + 1, x - half * 0.7f, y + step * 1.55f * 0.72f, PAPER);
  }
}

void drawForeground(const Scene &s, int ox, int oy, bool ink) {
  for (int x = 0; x < s.width; x++) {
    const float d = x / s.sx;
    const float left = s.height - 30 * s.sy * expf(-(d / 78) * (d / 78)) - 2 * sinf(d * 0.4f);
    const float right = s.height - 22 * s.sy * expf(-((400 - d) / 52) * ((400 - d) / 52)) - 2 * sinf(d * 0.5f);
    s.c.vline(x + ox, (int)lroundf(left < right ? left : right) + oy, s.height - 1, ink);
  }
  for (const float *p : PINES) drawPine(s.c, p[0] * s.sx, p[1] * s.sy, p[2] * s.sy, ox, oy, ink);
}

void drawDaySky(const Scene &s, const Model &m, float sunX, float sunY, int clouds) {
  Canvas &c = s.c;
  static const float HATCH[] = {0, 2, 4, 6, 9, 12, 16, 21, 27, 34, 43, 54};
  Rng rng(21);
  int k = 0;
  for (float row : HATCH) {
    const int y = (int)lroundf(row * s.sy);
    if (k < 8) {
      c.hline(0, s.width - 1, y);
    } else {
      const int dash = 26 - (k - 8) * 5, gap = 5 + (k - 8) * 5;
      for (int x = -rng.range(0, 19); x < s.width;) {
        const int run = dash + rng.range(0, 7);
        c.hline(x, x + run, y);
        x += run + gap + rng.range(0, 5);
      }
    }
    k++;
  }

  if (m.hasDay) {
    // The sun's path for the day, with Dhuhr and Asr marked on it.
    const float rise = m.prayer[Sunrise], span = m.prayer[Maghrib] - rise;
    const auto at = [&](float minute, float &x, float &y) {
      const float f = (minute - rise) / span;
      x = (30 + f * 340) * s.sx;
      y = s.horizon - sinf(PI * f) * 128 * s.sy;
    };
    const int steps = (int)(68 * s.sx);
    for (int i = 0; i <= steps; i++) {
      float x, y;
      at(rise + span * i / steps, x, y);
      const int px = (int)lroundf(x), py = (int)lroundf(y);
      c.fill(px - 1, py - 1, px + 1, py + 1, PAPER);
      c.set(px, py);
    }
    const Prayer marked[] = {Dhuhr, Asr};
    for (Prayer which : marked) {
      float x, y;
      at(m.prayer[which], x, y);
      const int px = (int)lroundf(x), py = (int)lroundf(y);
      for (int dy = -5; dy <= 5; dy++) {
        const int half = 5 - abs(dy);
        c.hline(px - half, px + half, py + dy, PAPER);
        c.set(px - half, py + dy);
        c.set(px + half, py + dy);
      }
      c.set(px, py);
    }
  }

  const float r = 22 * s.scale;
  c.disc(sunX, sunY, r + 9, PAPER);
  c.circle(sunX, sunY, r - 1, INK, 2);
  for (int a = 0; a < 24; a++) {
    const float cs = cosf(a * PI / 12), sn = sinf(a * PI / 12);
    const float r0 = r + 5, r1 = r + (a % 2 == 0 ? 11 : 8);
    c.line(sunX + cs * r0, sunY + sn * r0, sunX + cs * r1, sunY + sn * r1);
  }
  for (int i = 0; i < clouds; i++) {
    drawCloud(c, CLOUDS[i][0] * s.sx, CLOUDS[i][1] * s.sy, CLOUDS[i][2] * s.scale, INK);
  }
  if (clouds <= 2) {
    static const float BIRDS[][2] = {{176, 96}, {190, 88}, {203, 99}};
    for (const float *bird : BIRDS) {
      const float x = bird[0] * s.sx, y = bird[1] * s.sy;
      c.line(x - 4, y - 2, x, y);
      c.line(x, y, x + 4, y - 3);
    }
  }
}

void drawNightSky(const Scene &s, const Model &m, float moonX, float moonY, int clouds) {
  Canvas &c = s.c;
  c.fill(0, 0, s.width - 1, s.horizon, INK);
  Rng rng(5);
  const int stars = (int)(95 * s.sx * s.sy);
  for (int i = 0; i < stars; i++) {
    const int x = rng.range(0, s.width - 1), y = rng.range(0, (int)(150 * s.sy) - 1);
    c.set(x, y, PAPER);
    if (rng.unit() < 0.13f) {
      c.set(x + 1, y, PAPER);
      c.set(x - 1, y, PAPER);
      c.set(x, y + 1, PAPER);
      c.set(x, y - 1, PAPER);
    }
  }
  const float r = 17 * s.scale;
  float lit = (1 - cosf(2 * PI * m.moonPhase)) / 2;
  if (lit < 0.14f) lit = 0.14f;
  c.disc(moonX, moonY, r, PAPER);
  if (lit < 0.97f) {
    const float shift = 2 * r * lit * (m.moonPhase < 0.5f ? -1 : 1);
    c.disc(moonX + shift, moonY - r * 0.2f, r, INK);
  }
  for (int i = 1; i < clouds; i++) {
    drawCloud(c, CLOUDS[i][0] * s.sx, CLOUDS[i][1] * s.sy, CLOUDS[i][2] * s.scale, PAPER);
  }
}

void drawTerrain(const Scene &s, const float *farY, const float *nearY) {
  Canvas &c = s.c;
  // Far range: lit faces, shaded faces, snow caps.
  for (int x = 0; x < s.width; x++) {
    const float top = farY[x], designX = x / s.sx, designTop = top / s.sy;
    for (int y = (int)ceilf(top); y < s.horizon; y++) {
      const float depth = (y - top) / s.sy;
      const bool shaded = rises(FAR_RANGE, designX - depth * 0.5f);
      const bool cap =
          designTop < 116 && depth < (116 - designTop) * 0.34f + 2.5f * sinf(designX * 0.9f) + (shaded ? 0 : 3);
      bool ink;
      if (cap) {
        ink = false;
      } else if (shaded) {
        ink = s.night || ((x - y) & 3) == 0;
      } else {
        const bool dot = y % 4 == 0 && x % 4 == (y / 4 % 2) * 2;
        ink = s.night ? !dot : dot;
      }
      c.set(x, y, ink);
    }
  }
  for (int x = 0; x + 1 < s.width; x++) c.line(x, farY[x], x + 1, farY[x + 1], !s.night);

  // Near range: a dark engraved mass.
  const int pitch = s.night ? 5 : 3;
  for (int x = 0; x < s.width; x++) {
    for (int y = (int)ceilf(nearY[x]); y < s.horizon; y++) c.set(x, y, (x + y) % pitch != 0);
  }
  for (int x = 0; x + 1 < s.width; x++) c.line(x, nearY[x], x + 1, nearY[x + 1], !s.night);

  Rng rng(9);
  for (int x = 0; x < s.width; x++) {
    const float shore = s.horizon - 3 - 3 * fabsf(sinf(x / s.sx * 0.31f)) - 2 * rng.unit();
    c.vline(x, (int)lroundf(shore), s.horizon + 1);
  }
}

/** Ruled water, with the light's path left open. */
void drawLake(const Scene &s, float lightX) {
  Canvas &c = s.c;
  if (s.night) c.fill(0, s.horizon + 2, s.width - 1, s.height - 1, INK);
  Rng rng(31);
  int k = 0;
  for (int y = s.horizon + 3; y < s.height; k++) {
    const float path = 5 + (y - s.horizon) * 0.2f + rng.uniform(0, 8);
    if (s.night) {
      for (int x = rng.range(0, 29); x < s.width;) {
        const int run = rng.range(4, 16);
        if (fabsf(x - lightX) > 40) c.hline(x, x + run, y, PAPER);
        x += run + rng.range(14, 46);
      }
      c.hline((int)(lightX - path), (int)(lightX + path), y, PAPER);
    } else {
      c.hline(0, s.width - 1, y);
      c.hline((int)(lightX - path), (int)(lightX + path), y, PAPER);
      if (k > 2) {
        for (int i = 0; i < 3; i++) {
          const int x = rng.range(0, s.width - 1);
          c.hline(x, x + rng.range(6, 22), y, PAPER);
        }
      }
    }
    y += k < 3 ? 2 : k < 8 ? 3 : 4;
  }
}

void drawFog(const Scene &s) {
  Rng rng(77);
  for (int y = s.horizon - (int)(70 * s.sy); y < s.horizon + 10; y += 3) {
    for (int x = -rng.range(0, 30); x < s.width;) {
      const int run = rng.range(20, 70);
      s.c.hline(x, x + run, y, PAPER);
      x += run + rng.range(4, 18);
    }
  }
}

void drawSnowfall(const Scene &s, uint32_t tick) {
  Rng rng(101);
  const int flakes = (int)(170 * s.sx * s.sy);
  for (int i = 0; i < flakes; i++) {
    const int x0 = rng.range(0, s.width - 2), y0 = rng.range(0, s.height - 2), speed = rng.range(1, 3);
    const bool big = rng.unit() < 0.4f;
    const int x = x0 + (int)lroundf(2 * sinf((tick + i * 7) * 0.2f));
    const int y = (int)((y0 + (uint64_t)tick * speed) % (s.height - 1));
    const bool tone = s.night ? PAPER : !s.c.get(x, y);
    s.c.set(x, y, tone);
    if (big) {
      s.c.set(x + 1, y, tone);
      s.c.set(x, y + 1, tone);
      s.c.set(x + 1, y + 1, tone);
    }
  }
}

void drawRain(const Scene &s, uint32_t tick, bool light) {
  Rng rng(202);
  const int drops = (int)((light ? 50 : 120) * s.sx * s.sy), length = light ? 3 : 7;
  for (int i = 0; i < drops; i++) {
    const int x0 = rng.range(0, s.width - 1), y0 = rng.range(0, s.height - 1);
    const int y = (int)((y0 + (uint64_t)tick * 11) % s.height);
    const int x = (int)((x0 + (uint64_t)tick * (s.width - 4)) % s.width);
    for (int j = 0; j < length; j++) s.c.invert(x - j / 2, y + j);
  }
}

void formatClock(char *out, size_t size, int minutes) {
  snprintf(out, size, "%02d:%02d", minutes / 60 % 24, minutes % 60);
}

void drawCaption(Canvas &c, const Model &m, int top) {
  const int w = c.width(), h = c.height();
  char text[64];
  c.fill(0, top, w - 1, h - 1, PAPER);
  c.fill(0, top, w - 1, top + 1, INK);

  formatClock(text, sizeof(text), m.minuteOfDay);
  const int clockWidth = c.text(10, top + 9, text, fontSerifTime);
  const int rule = 10 + clockWidth + 9;
  c.vline(rule, top + 8, top + 31);
  const int left = rule + 9;

  drawBattery(c, w - 10 - 18, top + 23, m);
  const int rightEdge = m.hasBattery ? w - 10 - 18 - 7 : w - 10;

  if (!m.hasDay) {
    c.text(left, top + 9, "Waiting for the almanac", fontSerifHead);
    c.text(left, top + 24, "Connect Wi-Fi to load today", fontSerifBody);
    return;
  }

  snprintf(text, sizeof(text), "%s %d %s", m.weekday, m.dayOfMonth, m.month);
  c.text(left, top + 9, text, fontSerifHead);
  if (m.hasWeather) snprintf(text, sizeof(text), "%s  ·  %d° %s", m.hijri, m.tempC, skyName(m.sky));
  else snprintf(text, sizeof(text), "%s", m.hijri);
  c.text(left, top + 24, text, fontSerifBody);

  const NextPrayer next = nextPrayer(m);
  c.text(w - 10, top + 9, PRAYER_NAMES[next.which], fontSerifHead, INK, Align::Right);
  snprintf(text, sizeof(text), "in %d:%02d", next.minutesAway / 60, next.minutesAway % 60);
  c.text(rightEdge, top + 24, text, fontSerifBody, INK, Align::Right);

  const int rowTop = top + 37;
  c.hline(0, w - 1, rowTop);
  for (int k = 0; k < PRAYER_COUNT; k++) {
    const int x0 = k * w / PRAYER_COUNT, x1 = (k + 1) * w / PRAYER_COUNT;
    const bool active = k == next.which;
    if (active) c.fill(x0, rowTop + 1, x1 - 1, h - 1, INK);
    else if (k) c.vline(x0, rowTop + 7, h - 7);
    c.text((x0 + x1) / 2, rowTop + 8, PRAYER_NAMES[k], fontLabel, !active, Align::Center, 1);
    formatClock(text, sizeof(text), m.prayer[k]);
    c.text((x0 + x1) / 2, rowTop + 19, text, fontMono, !active, Align::Center);
  }
}

}  // namespace

void drawWindow(Canvas &c, const Model &m) {
  static float farY[MAX_WIDTH + 1], nearY[MAX_WIDTH + 1];
  const int width = c.width() > MAX_WIDTH ? MAX_WIDTH : c.width();
  const int sceneHeight = c.height() - STRIP_HEIGHT;
  const float sx = width / 400.0f, sy = sceneHeight / 228.0f;

  const float rise = m.hasDay ? m.prayer[Sunrise] : 420, set = m.hasDay ? m.prayer[Maghrib] : 1080;
  const float now = m.minuteOfDay + m.second / 60.0f;
  const bool night = now < rise || now >= set;
  Scene s = {c, width, sceneHeight, (int)lroundf(176 * sy), sx, sy, sx < sy ? sx : sy, night};

  // Sun by day, moon by night: both ride the same arc across the sky.
  const float along = night ? ((now >= set ? now : now + 1440) - set) / (rise + 1440 - set) : (now - rise) / (set - rise);
  const float lightX = (30 + along * 340) * sx, lightY = s.horizon - sinf(PI * along) * 128 * sy;

  const Sky sky = m.hasWeather ? m.sky : Sky::Clear;
  const int clouds = sky == Sky::Clear ? 1 : sky == Sky::Partly ? 2 : sky == Sky::Cloud || sky == Sky::Fog ? 4 : 5;

  c.clear();
  c.clip(0, 0, width - 1, sceneHeight - 1);
  traceRidge(farY, FAR_RANGE, s, 3, 2.2f);
  traceRidge(nearY, NEAR_RANGE, s, 8, 1.6f);
  if (night) drawNightSky(s, m, lightX, lightY, clouds);
  else drawDaySky(s, m, lightX, lightY, clouds);
  drawTerrain(s, farY, nearY);
  drawLake(s, lightX);
  if (sky == Sky::Fog) drawFog(s);

  if (night) {
    // A moonlit rim keeps the dark foreground readable against the dark water.
    drawForeground(s, -1, 0, PAPER);
    drawForeground(s, 1, 0, PAPER);
    drawForeground(s, 0, -1, PAPER);
  }
  drawForeground(s, 0, 0, INK);

  if (sky == Sky::Snow) {
    for (const float *p : PINES) drawPineSnow(c, p[0] * sx, p[1] * sy, p[2] * sy);
    drawSnowfall(s, m.tick);
  } else if (sky == Sky::Drizzle || sky == Sky::Rain || sky == Sky::Thunder) {
    drawRain(s, m.tick, sky == Sky::Drizzle);
  }

  c.unclip();
  drawCaption(c, m, sceneHeight);
}

}  // namespace ink
