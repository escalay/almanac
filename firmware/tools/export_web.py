#!/usr/bin/env python3
"""Builds each board and writes the browser flasher's parts + manifest to ../web/firmware/<board>/.

Four separate parts, not one merged image: the flasher then leaves the settings region
(0x9000-0xe000) alone, so installing an update keeps Wi-Fi and configuration.

Only boards that ../web/boards.json gives a manifest are exported, unless --board names others.

Usage: python3 tools/export_web.py [--version V] [--skip-build] [--board ID ...]
"""
import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT.parent / 'web'
# board env -> chip family as ESP Web Tools names it, where its bootloader sits, and the size of its first app slot
# (ota_0 in partitions_ota.csv on 16 MB boards, app0 in min_spiffs.csv on 4 MB ones).
BOARDS = {
    'waveshare-esp32s3-rlcd-4-2': ('ESP32-S3', 0x0000, 0x300000),
    'seeed-xiao-epaper-7-5': ('ESP32-C3', 0x0000, 0x1E0000),
    'waveshare-epaper-5-83': ('ESP32', 0x1000, 0x1E0000),
    'waveshare-esp32s3-touch-lcd-4': ('ESP32-S3', 0x0000, 0x300000),
}


def parts(bootloader):
    return [(bootloader, 'bootloader.bin'), (0x8000, 'partitions.bin'), (0xE000, 'boot_app0.bin'), (0x10000, 'firmware.bin')]


def pio():
    for candidate in (Path.home() / '.local/share/uv/tools/platformio/bin/pio', Path.home() / '.platformio/penv/bin/pio'):
        if candidate.exists():
            return str(candidate)
    return shutil.which('pio') or exit('PlatformIO not found')


def version():
    try:
        return subprocess.check_output(['git', 'describe', '--tags', '--always', '--dirty'], cwd=ROOT, text=True).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return 'dev'


def boot_app0():
    hits = sorted(Path.home().glob('.platformio/packages/framework-arduinoespressif32*/tools/partitions/boot_app0.bin'))
    return hits[-1] if hits else exit('boot_app0.bin not found: build once so the framework is installed')


def export(board, tag, skip_build):
    chip, bootloader, app_slot = BOARDS[board]
    PARTS = parts(bootloader)
    build = ROOT / '.pio' / 'build' / board
    out = WEB / 'firmware' / board
    out.mkdir(parents=True, exist_ok=True)
    if not skip_build:
        env = dict(os.environ, PLATFORMIO_BUILD_FLAGS=f'-DALMANAC_FW_VERSION=\\"{tag}\\"')
        subprocess.run([pio(), 'run', '-d', str(ROOT), '-e', board], check=True, env=env)
    sources = {name: build / name for _, name in PARTS} | {'boot_app0.bin': boot_app0()}
    for offset, name in PARTS:
        size = sources[name].stat().st_size
        limit = {'partitions.bin': 0x9000, 'firmware.bin': offset + app_slot}.get(name, offset + size)
        if name == 'bootloader.bin':
            limit = 0x8000
        if offset + size > limit:
            exit(f'{board}: {name} ({size} bytes at {offset:#x}) overruns {limit:#x}')
        shutil.copy2(sources[name], out / name)
    manifest = {
        'name': 'Almanac',
        'version': tag,
        # true = show an optional erase box, unticked by default, so settings survive an update.
        'new_install_prompt_erase': True,
        'builds': [{'chipFamily': chip, 'parts': [{'path': name, 'offset': offset} for offset, name in PARTS]}],
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'{board}: firmware {(out / "firmware.bin").stat().st_size // 1024} KB -> {out.relative_to(ROOT.parent)}')


parser = argparse.ArgumentParser()
parser.add_argument('--version', default=None)
parser.add_argument('--skip-build', action='store_true')
parser.add_argument('--board', action='append', help='export this board even without a manifest in ../web/boards.json')
args = parser.parse_args()
published = [entry['id'] for entry in json.loads((WEB / 'boards.json').read_text()) if entry.get('manifest')]
for board in args.board or published:
    export(board, args.version or version(), args.skip_build)
