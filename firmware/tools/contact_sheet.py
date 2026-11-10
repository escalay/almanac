#!/usr/bin/env python3
"""Tiles docs/screens/*.png at 2x into one sheet for a quick look: contact_sheet.py <out.png> <png>..."""
import sys

from PIL import Image

out, *paths = sys.argv[1:]
images = [Image.open(p).convert('L') for p in paths]
images = [im.resize((im.width * 2, im.height * 2), Image.NEAREST) for im in images]
width = max(im.width for im in images) + 24
sheet = Image.new('L', (width, sum(im.height + 24 for im in images)), 150)
y = 12
for im in images:
    sheet.paste(im, (12, y))
    y += im.height + 24
sheet.save(out)
