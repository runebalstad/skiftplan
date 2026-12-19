#!/usr/bin/env python3
"""Builds every app icon from tools/icons/source.png.

    python3 tools/icons/make-icons.py              # the arcs icon (default)
    python3 tools/icons/make-icons.py --style buer # original icon, for app stores

1. Colours the four arcs (yellow, green, blue, red, as the old Skiftplan icon).
2. Writes transparent and white-background variants for the desktop app,
   Linux icon sizes, a Windows .ico, Android launcher icons and the iOS icon.
"""
import subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
COLORS = ['#E9E624', '#4DA530', '#283989', '#D31B10']  # left to right

STYLE = sys.argv[sys.argv.index('--style') + 1] if '--style' in sys.argv else 'arcs'
art_path = HERE / f'art-{STYLE}.png'
if STYLE == 'buer':
    subprocess.run(['rsvg-convert', '-w', '1500', str(HERE / 'buer.svg'), '-o', str(art_path)], check=True)
else:
    subprocess.run([sys.executable, '-I', str(HERE / 'recolor.py'), str(HERE / 'source.png'), str(art_path), *COLORS], check=True)
art = Image.open(art_path).convert('RGBA')
art = art.crop(art.getbbox())  # tight box around the arcs


def fit(size, pad_ratio):
    """The arcs centred on a transparent square, `pad_ratio` of the side kept free."""
    inner = round(size * (1 - 2 * pad_ratio))
    a = art.resize((inner, round(inner * art.height / art.width)), Image.LANCZOS)
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    im.alpha_composite(a, ((size - a.width) // 2, (size - a.height) // 2))
    return im


def clear(size):
    # Small icons get less padding so the arcs keep some weight.
    return fit(size, 0.04 if size <= 32 else 0.08)


def white(size, square=False):
    bg = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg)
    if square:
        d.rectangle([0, 0, size - 1, size - 1], fill='#FFFFFF')
    else:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=round(size * 0.22), fill='#FFFFFF')
    bg.alpha_composite(fit(size, 0.08 if size <= 32 else 0.18))
    return bg


def mono(size, pad):
    a = fit(size, pad)
    alpha = a.getchannel('A')
    return Image.merge('RGBA', (alpha.point(lambda v: 255),) * 3 + (alpha,))


def save(im, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True)


# Desktop app (window, taskbar, tray) – both variants, switchable at runtime.
for v, make in (('clear', clear), ('white', white)):
    for s in (16, 22, 24, 32, 48, 64, 128, 256, 512):
        save(make(s), ROOT / f'src/renderer/icons/{v}-{s}.png')
save(clear(256), ROOT / 'src/renderer/icon.png')

# Linux packages: hicolor sizes (electron-builder reads build/icons/NxN.png).
for s in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
    save(clear(s), ROOT / f'build/icons/{s}x{s}.png')
save(clear(1024), ROOT / 'build/icon.png')

# Windows: multi-size .ico.
ico_sizes = [16, 24, 32, 48, 64, 128, 256]
clear(256).save(ROOT / 'build/icon.ico', sizes=[(s, s) for s in ico_sizes], append_images=[clear(s) for s in ico_sizes[:-1]])

# Android: legacy and round launcher icons, adaptive foreground and monochrome layers.
RES = ROOT / 'mobile/android/app/src/main/res'
for dens, legacy in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    save(clear(legacy), RES / f'mipmap-{dens}/ic_launcher.png')
    save(clear(legacy), RES / f'mipmap-{dens}/ic_launcher_round.png')
    fg = legacy * 108 // 48  # adaptive layers are 108dp, content within the middle 66dp
    save(fit(fg, 0.22), RES / f'mipmap-{dens}/ic_launcher_foreground.png')
    save(mono(fg, 0.22), RES / f'mipmap-{dens}/ic_launcher_monochrome.png')

# iOS requires an opaque 1024 px icon; iOS rounds the corners itself.
save(white(1024, square=True).convert('RGB'), ROOT / 'mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
# Microsoft Store (MSIX) tiles: electron-builder picks these up from build/appx.
for name, (w, h) in {'StoreLogo': (50, 50), 'Square44x44Logo': (44, 44), 'Square150x150Logo': (150, 150),
                     'Wide310x150Logo': (310, 150), 'LargeTile': (310, 310), 'SmallTile': (71, 71)}.items():
    side = min(w, h)
    tile = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    tile.alpha_composite(fit(round(side * (0.9 if side < 100 else 0.7)), 0), ((w - round(side * (0.9 if side < 100 else 0.7))) // 2, (h - round(side * (0.9 if side < 100 else 0.7))) // 2))
    save(tile, ROOT / f'build/appx/{name}.png')
save(white(300, square=False), ROOT / f'store/msstore/logo-300-{STYLE}.png')

# Splash screens (Android and iOS): the icon centred on the app's light background,
# regenerated in place at whatever sizes the native projects use.
for f in list((ROOT / 'mobile/android/app/src/main/res').glob('drawable*/splash.png')) + \
         list((ROOT / 'mobile/ios/App/App/Assets.xcassets/Splash.imageset').glob('*.png')):
    w, h = Image.open(f).size
    side = round(min(w, h) * 0.3)
    sp = Image.new('RGBA', (w, h), '#E9EDF0')
    sp.alpha_composite(fit(side, 0), ((w - side) // 2, (h - side) // 2))
    sp.convert('RGB').save(f, optimize=True)

# Store listing icon: 512 px, opaque (the store rounds it).
save(white(512, square=True).convert('RGB'), ROOT / f'store/play/icon-512-{STYLE}.png')
print('ikoner laget:', STYLE)
