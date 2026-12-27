"""Average saturation and brightness (HSV) of screenshots: python3 tools/measure.py shot.png ..."""
import sys

import numpy as np
from PIL import Image

for path in sys.argv[1:]:
    a = np.asarray(Image.open(path).convert('RGB').resize((480, 270))) / 255.0
    high, low = a.max(2), a.min(2)
    saturation = np.where(high > 0, (high - low) / np.maximum(high, 1e-6), 0)
    print(f'{path}  saturation {saturation.mean():.2f}  brightness {high.mean():.2f}')
