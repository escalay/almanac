#!/bin/sh
# Builds the host renderer and writes every screen to docs/screens/ (the same C++ the boards run).
set -e
cd "$(dirname "$0")/.."
mkdir -p .build docs/screens
clang++ -std=c++17 -O2 -Wall -Wextra -Ilib/ink/src lib/ink/src/ink/*.cpp tools/host/render.cpp -o .build/render
r() { .build/render "$@"; }
r window    400 300 14:32 0 0 docs/screens/window-day.png
r window    400 300 21:40 6 0 docs/screens/window-night-snow.png
r window    400 300 10:05 5 0 docs/screens/window-rain.png
r barograph 400 300 14:32 0 0 docs/screens/barograph.png
r window    800 480 14:32 1 0 docs/screens/window-800x480.png
r barograph 800 480 14:32 0 0 docs/screens/barograph-800x480.png
echo "wrote docs/screens/"
