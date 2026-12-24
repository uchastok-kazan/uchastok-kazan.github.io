"""
Generate clean, rare topographic contour lines (step 5 m, index every 10 m)
around our 5 Kazan locations directly from AWS Terrarium DEM tiles (z=12).
Saves compact static public/contours.geojson (~150 KB).
"""
import io
import json
import math
import urllib.request
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

ROOT = Path(r"D:\pro\26 12 17 katalog-uchastkov")
CATALOG_PATH = ROOT / "public" / "catalog-data.json"
OUT_PATH = ROOT / "public" / "contours.geojson"

ZOOM = 12  # ~38 m/px at lat 55.8 — ideal smooth regional relief without jagged micro-noise
RADIUS_KM = 2.0
STEP_M = 5.0


def lonlat_to_tile(lon: float, lat: float, z: int):
    n = 2 ** z
    x = int((lon + 180.0) / 360.0 * n)
    lat_rad = math.radians(lat)
    y = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return x, y


def tile_pixel_to_lonlat(tx: float, ty: float, z: int):
    n = 2 ** z
    lon = tx / n * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * ty / n))))
    return lon, lat


def fetch_terrarium_tile(z: int, x: int, y: int) -> np.ndarray:
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    req = urllib.request.Request(url, headers={"User-Agent": "uchastok-kazan-contours/1.0"})
    raw = urllib.request.urlopen(req, timeout=25).read()
    arr = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB"), dtype=np.float64)
    # AWS Terrarium formula: elevation_m = (R * 256 + G + B / 256) - 32768
    return (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0


def gaussian_smooth(grid: np.ndarray, passes: int = 3) -> np.ndarray:
    """Fast separable 3-tap binomial smoothing to produce cartographic-quality smooth contours."""
    g = grid.copy()
    for _ in range(passes):
        # Horizontal pass
        p = np.pad(g, ((0, 0), (1, 1)), mode="edge")
        g = 0.25 * p[:, :-2] + 0.5 * p[:, 1:-1] + 0.25 * p[:, 2:]
        # Vertical pass
        p = np.pad(g, ((1, 1), (0, 0)), mode="edge")
        g = 0.25 * p[:-2, :] + 0.5 * p[1:-1, :] + 0.25 * p[2:, :]
    return g


def simplify_line(coords, min_step_m=18.0):
    if len(coords) <= 3:
        return coords
    out = [coords[0]]
    lat_cos = math.cos(math.radians(coords[0][1]))
    for pt in coords[1:-1]:
        dx = (pt[0] - out[-1][0]) * 111_320.0 * lat_cos
        dy = (pt[1] - out[-1][1]) * 111_320.0
        if math.hypot(dx, dy) >= min_step_m:
            out.append(pt)
    out.append(coords[-1])
    return out


def line_length_m(coords):
    if len(coords) < 2:
        return 0.0
    lat_cos = math.cos(math.radians(coords[0][1]))
    total = 0.0
    for i in range(len(coords) - 1):
        dx = (coords[i + 1][0] - coords[i][0]) * 111_320.0 * lat_cos
        dy = (coords[i + 1][1] - coords[i][1]) * 111_320.0
        total += math.hypot(dx, dy)
    return total


def main():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    tile_cache = {}
    features = []

    for loc in catalog["locations"]:
        loc_id = loc["id"]
        lon0, lat0 = loc["coords"]
        dlat = RADIUS_KM / 111.32
        dlon = RADIUS_KM / (111.32 * math.cos(math.radians(lat0)))
        min_lon, max_lon = lon0 - dlon, lon0 + dlon
        min_lat, max_lat = lat0 - dlat, lat0 + dlat

        x0, y0 = lonlat_to_tile(min_lon, max_lat, ZOOM)
        x1, y1 = lonlat_to_tile(max_lon, min_lat, ZOOM)

        # Stitch tiles covering this location's bbox
        cols = x1 - x0 + 1
        rows = y1 - y0 + 1
        mosaic = np.zeros((rows * 256, cols * 256), dtype=np.float64)
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                key = (ZOOM, tx, ty)
                if key not in tile_cache:
                    tile_cache[key] = fetch_terrarium_tile(ZOOM, tx, ty)
                r = (ty - y0) * 256
                c = (tx - x0) * 256
                mosaic[r : r + 256, c : c + 256] = tile_cache[key]

        # Crop to exact bbox around location + smooth for clean rare cartographic contours
        n = 2 ** ZOOM
        px_min = max(0, int(((min_lon + 180.0) / 360.0 * n - x0) * 256))
        px_max = min(cols * 256 - 1, int(((max_lon + 180.0) / 360.0 * n - x0) * 256) + 1)
        py_min = max(0, int(((1.0 - math.asinh(math.tan(math.radians(max_lat))) / math.pi) / 2.0 * n - y0) * 256))
        py_max = min(rows * 256 - 1, int(((1.0 - math.asinh(math.tan(math.radians(min_lat))) / math.pi) / 2.0 * n - y0) * 256) + 1)

        sub = gaussian_smooth(mosaic[py_min : py_max + 1, px_min : px_max + 1], passes=4)
        h_rows, w_cols = sub.shape
        xs_grid = np.arange(w_cols) + px_min
        ys_grid = np.arange(h_rows) + py_min

        # Reference elevation at location center to classify relative height gently (higher / level / lower)
        cx_px = ((lon0 + 180.0) / 360.0 * n - x0) * 256 - px_min
        cy_px = ((1.0 - math.asinh(math.tan(math.radians(lat0))) / math.pi) / 2.0 * n - y0) * 256 - py_min
        ref_ele = float(sub[int(np.clip(round(cy_px), 0, h_rows - 1)), int(np.clip(round(cx_px), 0, w_cols - 1))])

        e_min = math.floor(float(sub.min()) / STEP_M) * STEP_M
        e_max = math.ceil(float(sub.max()) / STEP_M) * STEP_M
        levels = np.arange(e_min, e_max + 0.1, STEP_M)

        fig, ax = plt.subplots()
        cs = ax.contour(xs_grid, ys_grid, sub, levels=levels)
        loc_count = 0

        for lvl, segs in zip(cs.levels, cs.allsegs):
            lvl_int = int(round(float(lvl)))
            is_major = (lvl_int % 10) == 0
            rel = lvl_int - ref_ele
            band = "high" if rel >= 4.0 else ("low" if rel <= -4.0 else "mid")
            for seg in segs:
                if len(seg) < 4:
                    continue
                geo = []
                for px, py in seg:
                    lon, lat = tile_pixel_to_lonlat(x0 + px / 256.0, y0 + py / 256.0, ZOOM)
                    # Clip cleanly inside circular ~1.85 km radius around location for tidy edges
                    d_km = math.hypot(
                        (lon - lon0) * 111.32 * math.cos(math.radians(lat0)),
                        (lat - lat0) * 111.32,
                    )
                    if d_km <= RADIUS_KM * 0.94:
                        geo.append([round(lon, 5), round(lat, 5)])
                if len(geo) < 3:
                    continue
                geo = simplify_line(geo, min_step_m=22.0)
                if len(geo) < 2 or line_length_m(geo) < 160.0:
                    continue
                features.append({
                    "type": "Feature",
                    "properties": {
                        "locationId": loc_id,
                        "major": is_major,
                        "band": band,
                    },
                    "geometry": {
                        "type": "LineString",
                        "coordinates": geo,
                    },
                })
                loc_count += 1
        plt.close(fig)
        print(f"Contours for {loc_id:16}: {loc_count:3d} lines (range {e_min:.0f}..{e_max:.0f} m, ref={ref_ele:.1f} m)")

    fc = {"type": "FeatureCollection", "features": features}
    OUT_PATH.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024.0
    print(f"Saved {OUT_PATH} ({len(features)} features, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
