#!/usr/bin/env python3
"""Turns 400x300 1-bit PNGs into a C header of row-major frames (1 = ink)."""
import sys

from PIL import Image

out, *paths = sys.argv[1:]
frames = []
for path in paths:
    image = Image.open(path).convert('1')
    assert image.size == (400, 300), path
    data = bytearray(15000)
    pixels = image.load()
    for y in range(300):
        for x in range(400):
            if pixels[x, y] == 0:
                data[y * 50 + (x >> 3)] |= 0x80 >> (x & 7)
    frames.append(data)
with open(out, 'w') as f:
    f.write('#pragma once\n#include <stddef.h>\n#include <stdint.h>\n\n')
    f.write(f'constexpr size_t BRINGUP_IMAGE_COUNT = {len(frames)};\n')
    f.write('const uint8_t BRINGUP_IMAGES[BRINGUP_IMAGE_COUNT][15000] = {\n')
    for data in frames:
        f.write('  {' + ','.join(str(b) for b in data) + '},\n')
    f.write('};\n')
