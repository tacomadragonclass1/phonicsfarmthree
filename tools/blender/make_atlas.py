#!/usr/bin/env python3
"""Paints the colour atlas the village kit models share: a 4 x 5 grid of hand-mixed swatches.

Each swatch is one colour broken up the way the game's other textures are: soft
blotches, a little hue drift, short brush streaks. tools/blender/make_village_kit.py
maps every part of every model into one swatch.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

SWATCHES = [
    ('wood', (150, 98, 58)), ('wood_dark', (104, 66, 42)), ('wood_pale', (196, 150, 98)), ('stone', (150, 148, 140)),
    ('stone_pale', (198, 192, 176)), ('iron', (58, 58, 64)), ('glow', (255, 214, 120)), ('awning_red', (198, 70, 56)),
    ('cream', (238, 224, 190)), ('straw', (220, 180, 84)), ('water', (92, 160, 190)), ('leaf', (96, 150, 70)),
    ('leaf_dark', (58, 110, 62)), ('pumpkin', (226, 128, 46)), ('apple', (196, 52, 48)), ('soil', (112, 78, 54)),
    ('petal_pink', (236, 140, 170)), ('petal_white', (246, 242, 232)), ('cloth_blue', (70, 110, 160)), ('duck', (250, 236, 150)),
]
COLUMNS, ROWS, CELL = 4, 5, 128


def swatch(rgb, seed):
    rng = np.random.default_rng(seed)
    def blotch(radius):
        noise = Image.fromarray((rng.random((CELL, CELL)) * 255).astype('uint8'))
        blurred = np.asarray(noise.filter(ImageFilter.GaussianBlur(radius)), dtype='float32') / 255
        return (blurred - blurred.mean()) / (blurred.std() + 1e-6)
    value = 1 + 0.07 * blotch(14) + 0.04 * blotch(4)
    streak = Image.fromarray((rng.random((CELL, CELL)) * 255).astype('uint8')).filter(ImageFilter.BoxBlur(1))
    streak = np.asarray(streak.resize((CELL, CELL // 8)).resize((CELL, CELL)), dtype='float32') / 255
    value += 0.05 * (streak - 0.5)
    warm = 0.03 * blotch(20)
    out = np.empty((CELL, CELL, 3), dtype='float32')
    out[..., 0] = rgb[0] * value * (1 + warm)
    out[..., 1] = rgb[1] * value
    out[..., 2] = rgb[2] * value * (1 - warm)
    return np.clip(out, 0, 255).astype('uint8')


def main(path):
    atlas = np.zeros((ROWS * CELL, COLUMNS * CELL, 3), dtype='uint8')
    for index, (_, rgb) in enumerate(SWATCHES):
        row, column = divmod(index, COLUMNS)
        atlas[row * CELL:(row + 1) * CELL, column * CELL:(column + 1) * CELL] = swatch(rgb, index + 1)
    Image.fromarray(atlas).save(path)


if __name__ == '__main__':
    main(sys.argv[1])
