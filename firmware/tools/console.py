#!/usr/bin/env python3
"""Sends JSON commands to a board over USB serial and prints the replies.

Usage: console.py '{"cmd":"status"}' ['{"cmd":...}' ...]   (run with PlatformIO's python for pyserial)
"""
import glob
import sys
import time

import serial

port = serial.Serial(glob.glob('/dev/cu.usbmodem*')[0], 115200, timeout=0.5)
time.sleep(2.5)  # opening the port can reset the chip
port.reset_input_buffer()
for command in sys.argv[1:]:
    port.write(command.encode() + b'\n')
    deadline = time.time() + 4
    while time.time() < deadline:
        line = port.readline().decode(errors='replace').strip()
        if line.startswith('{'):
            print(line)
            break
