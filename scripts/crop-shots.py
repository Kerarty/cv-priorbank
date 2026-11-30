"""Обрезает пустой низ у высоких скриншотов и сохраняет JPEG для просмотра."""
from PIL import Image
import glob, os, sys

BG_TOL = 12
for path in sorted(glob.glob('shots/*-1280.png')):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.load()
    # фон считаем по левому нижнему углу
    bg = px[2, h - 2]
    last = 0
    for y in range(h - 1, 0, -12):
        row_has = False
        for x in range(0, w, 8):
            c = px[x, y]
            if abs(c[0]-bg[0]) > BG_TOL or abs(c[1]-bg[1]) > BG_TOL or abs(c[2]-bg[2]) > BG_TOL:
                row_has = True
                break
        if row_has:
            last = y + 40
            break
    cropped = im.crop((0, 0, w, min(h, max(last, 400))))
    out = path.replace('.png', '.jpg')
    cropped.save(out, quality=86)
    print(f'{os.path.basename(out):28s} {cropped.size}')
