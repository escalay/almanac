// Renders a screen to a PNG on the host: render <screen> <width> <height> <HH:MM> <sky> <tick> <out.png>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <vector>

#include "ink/screens.h"

namespace {

uint32_t crcTable[256];

uint32_t crc32(const uint8_t *data, size_t size, uint32_t crc = 0) {
  if (!crcTable[1]) {
    for (uint32_t n = 0; n < 256; n++) {
      uint32_t c = n;
      for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
      crcTable[n] = c;
    }
  }
  crc = ~crc;
  for (size_t i = 0; i < size; i++) crc = crcTable[(crc ^ data[i]) & 0xFF] ^ (crc >> 8);
  return ~crc;
}

void put32(std::vector<uint8_t> &out, uint32_t v) {
  for (int shift = 24; shift >= 0; shift -= 8) out.push_back(v >> shift);
}

void chunk(FILE *file, const char *type, const std::vector<uint8_t> &body) {
  std::vector<uint8_t> out;
  put32(out, body.size());
  out.insert(out.end(), type, type + 4);
  out.insert(out.end(), body.begin(), body.end());
  put32(out, crc32(out.data() + 4, out.size() - 4));
  fwrite(out.data(), 1, out.size(), file);
}

/** 1-bit greyscale PNG, stored (uncompressed) deflate. */
bool writePng(const char *path, const ink::Canvas &canvas) {
  std::vector<uint8_t> raw;
  for (int y = 0; y < canvas.height(); y++) {
    raw.push_back(0);
    for (int b = 0; b < canvas.stride(); b++) raw.push_back(~canvas.bits()[y * canvas.stride() + b]);
  }
  std::vector<uint8_t> zlib = {0x78, 0x01};
  uint32_t a = 1, b = 0;
  for (uint8_t byte : raw) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  for (size_t at = 0; at < raw.size(); at += 65535) {
    const size_t size = raw.size() - at < 65535 ? raw.size() - at : 65535;
    zlib.push_back(at + size == raw.size());
    zlib.push_back(size & 0xFF);
    zlib.push_back(size >> 8);
    zlib.push_back(~size & 0xFF);
    zlib.push_back((~size >> 8) & 0xFF);
    zlib.insert(zlib.end(), raw.begin() + at, raw.begin() + at + size);
  }
  put32(zlib, (b << 16) | a);

  FILE *file = fopen(path, "wb");
  if (!file) return false;
  fwrite("\x89PNG\r\n\x1a\n", 1, 8, file);
  std::vector<uint8_t> header;
  put32(header, canvas.width());
  put32(header, canvas.height());
  header.insert(header.end(), {1, 0, 0, 0, 0});
  chunk(file, "IHDR", header);
  chunk(file, "IDAT", zlib);
  chunk(file, "IEND", {});
  fclose(file);
  return true;
}

}  // namespace

int main(int argc, char **argv) {
  if (argc != 8) {
    fprintf(stderr, "usage: render <screen> <width> <height> <HH:MM> <sky 0-7> <tick> <out.png>\n");
    return 2;
  }
  const ink::Screen *screen = ink::findScreen(argv[1]);
  if (!screen) {
    fprintf(stderr, "unknown screen %s\n", argv[1]);
    return 2;
  }
  const int width = atoi(argv[2]), height = atoi(argv[3]);
  int hour = 0, minute = 0;
  sscanf(argv[4], "%d:%d", &hour, &minute);

  static ink::Model model;
  static ink::History history;
  ink::demoModel(model, history, hour * 60 + minute, (ink::Sky)atoi(argv[5]));
  model.tick = atoi(argv[6]);
  model.charging = model.minuteOfDay > 20 * 60;  // show both battery states across the gallery

  std::vector<uint8_t> bits((size_t)((width + 7) / 8) * height);
  ink::Canvas canvas(bits.data(), width, height);
  screen->draw(canvas, model);
  return writePng(argv[7], canvas) ? 0 : 1;
}
