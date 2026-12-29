"""Render a Web Mercator relief map from a numeric DEM. See README for attribution."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
height = np.load(ROOT / '.work/terrain/dem.npy')
height[:804, :612] = 0  # keep Taiwan and the islands offshore
rows, cols = height.shape
labels, _ = nd.label(height > 0)
land = np.bincount(labels.ravel())[labels] >= 6
land[labels == 0] = False
land = nd.binary_fill_holes(nd.binary_closing(land, iterations=2))
rng = np.random.default_rng(25)

def noise(step):
    m, n = rows // step + 1, cols // step + 1
    samples = rng.standard_normal((m, n), dtype=np.float32)
    return nd.zoom(samples, (rows/m, cols/n), order=1)

# Multiscale illumination, with light coming from the northwest.
light = np.zeros_like(height)
for sigma, wt in [(1.5, .35), (5, .42), (14, .23)]:
    dy, dx = np.gradient(nd.gaussian_filter(height, sigma))
    light += wt * (dx*.80 + dy*.60) / np.sqrt(64**2 + dx**2 + dy**2)
light = np.clip(light, -.9, .9)
elev = nd.gaussian_filter(height, 2.0) + noise(60)*14 + noise(11)*3
# Hypsometric tints, from the coastal plain to the alpine zone.
levels = [0, 65, 190, 490, 900, 1700, 2600, 3450]
palette = np.array([(250,244,217), (236,237,199), (201,226,171), (156,207,149),
                    (132,196,143), (105,180,138), (126,182,150), (191,203,175)])
dist = nd.distance_transform_edt(~land).astype('f')
dist_land = nd.distance_transform_edt(land).astype('f')
# Small offshore contour ripples are decorative, independent of depth.
padded = np.pad(dist, 60, mode='linear_ramp', end_values=320)
waves = nd.gaussian_filter(padded, 13)[60:-60,60:-60] + noise(100)*3
fade = np.clip(1-dist/170, 0, 1)
line = np.zeros_like(dist)
for r, power in [(38,.60),(78,.48),(123,.34)]:
    line += power * np.exp(-((waves-r)/2.1)**2)
coast = np.clip((6-dist)/4, 0, 1)
grain = rng.standard_normal(height.shape, dtype=np.float32)*2.2 + noise(4)*2.3 + noise(18)*1.9
out = np.empty((rows,cols,4), dtype='uint8')
for k in range(3):
    ground = np.interp(elev, levels, palette[:, k]) + light * [109,85,76][k] + grain
    ground -= np.maximum(0,4-dist_land)*[7,5,4][k]
    sea = [121,214,216][k] + (np.exp(-dist/18)*.83 + coast*.45)*[100,42,38][k]
    sea += (noise(22)*2.8 + grain*.65)
    sea = sea*(1-line) + 255*line
    out[:,:,k] = np.clip(np.where(land, ground, sea), 0, 255)
out[:,:,3] = np.where(land, 255, np.minimum(255, fade*170+coast*70+line*290))
y, x = np.ogrid[:rows,:cols]
edge = np.minimum(np.minimum(y, rows-1-y),np.minimum(x, cols-1-x))
out[:,:,3] = out[:,:,3] * np.clip(edge/65,0,1)
Image.fromarray(out).save(ROOT/'assets/terrain.webp', quality=89, method=5)
