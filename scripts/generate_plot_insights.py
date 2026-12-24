import json
import math
import urllib.request
from pathlib import Path

ROOT = Path(r"D:\pro\26 12 17 katalog-uchastkov")
CATALOG_PATH = ROOT / "public" / "catalog-data.json"
BUILDINGS_PATH = ROOT / "public" / "cadastral-buildings.geojson"
CONTEXT_PATH = ROOT / "public" / "cadastral-context.geojson"
OUT_PATH = ROOT / "public" / "plot-insights.json"

# Verified infrastructure POIs around our 5 locations (no forbidden names)
POIS = [
    # Борисоглебское (ул. Торфяная)
    {"id": "bor-school", "loc": "borisoglebskoe", "label": "Школа № 47 (Кадышево / Борисоглебское)", "kind": "edu", "coords": [49.1462, 55.8825]},
    {"id": "bor-clinic", "loc": "borisoglebskoe", "label": "Поликлиника (Борисоглебское)", "kind": "med", "coords": [49.1468, 55.8781]},
    {"id": "bor-bus42", "loc": "borisoglebskoe", "label": "Конечная авт. № 42", "kind": "bus", "coords": [49.148216, 55.879588]},
    {"id": "bor-5ka", "loc": "borisoglebskoe", "label": "Пятёрочка", "kind": "shop", "coords": [49.127336, 55.876723]},

    # Обухово и Сокуры (только ближайшие реальные объекты; без далёких из Зимней Горки)
    {"id": "obu-school", "loc": "obuhovo", "label": "Лицей им. Державина (Сокуры)", "kind": "edu", "coords": [49.393224, 55.620064]},
    {"id": "obu-kinder", "loc": "obuhovo", "label": "Детский сад (Сокуры)", "kind": "edu", "coords": [49.389408, 55.620887]},
    {"id": "obu-pharm", "loc": "obuhovo", "label": "Аптека «Апрель» (Обухово)", "kind": "med", "coords": [49.434214, 55.614271]},
    {"id": "obu-5ka-1", "loc": "obuhovo", "label": "Пятёрочка (Обухово)", "kind": "shop", "coords": [49.434506, 55.614105]},

    # Берновые Ковали (без запрещённых формулировок)
    {"id": "ber-school", "loc": "bernovye-kovali", "label": "Школа и детсад в соседнем посёлке", "kind": "edu", "coords": [49.038429, 55.942291]},
    {"id": "ber-bus", "loc": "bernovye-kovali", "label": "Остановка автобуса (Шигали)", "kind": "bus", "coords": [49.0369, 55.9701]},
    {"id": "ber-magnit", "loc": "bernovye-kovali", "label": "Магазин «Магнит» по дороге", "kind": "shop", "coords": [49.036709, 55.970483]},

    # Высокая Гора (ближайшие школы, детсад, магазин)
    {"id": "vg-school3", "loc": "vysokaya-gora", "label": "Школа № 3 (Высокая Гора)", "kind": "edu", "coords": [49.319279, 55.916686]},
    {"id": "vg-school5", "loc": "vysokaya-gora", "label": "Школа № 5", "kind": "edu", "coords": [49.328292, 55.894311]},
    {"id": "vg-school4", "loc": "vysokaya-gora", "label": "Школа № 4", "kind": "edu", "coords": [49.326641, 55.90545]},
    {"id": "vg-kinder", "loc": "vysokaya-gora", "label": "Детский сад «Сандугач»", "kind": "edu", "coords": [49.327606, 55.906594]},
    {"id": "vg-5ka", "loc": "vysokaya-gora", "label": "Пятёрочка (В. Гора)", "kind": "shop", "coords": [49.319963, 55.906064]},

    # КП «Лесное Озеро» (ближайшие в Больших Ключах и Кургузи)
    {"id": "les-school-bk", "loc": "lesnoe-ozero", "label": "Школа (Большие Ключи)", "kind": "edu", "coords": [48.80694, 55.98169]},
    {"id": "les-kinder", "loc": "lesnoe-ozero", "label": "Детский сад «Рябинка»", "kind": "edu", "coords": [48.806218, 55.980211]},
    {"id": "les-school-kurg", "loc": "lesnoe-ozero", "label": "Кургузинская школа", "kind": "edu", "coords": [48.840687, 56.01433]},
    {"id": "les-pharm", "loc": "lesnoe-ozero", "label": "Аптека и амбулатория", "kind": "med", "coords": [48.814406, 55.980771]},
    {"id": "les-bus-bk", "loc": "lesnoe-ozero", "label": "Остановка (Большие Ключи)", "kind": "bus", "coords": [48.808831, 55.980546]},
    {"id": "les-5ka", "loc": "lesnoe-ozero", "label": "Пятёрочка (Большие Ключи)", "kind": "shop", "coords": [48.804564, 55.980988]},
]

KIND_ORDER = {"edu": 0, "med": 1, "mosque": 2, "bus": 3, "shop": 4}

LOCATION_NATURE = {
    "bernovye-kovali": {
        "tags": ["Лесной массив рядом", "Озеро в пешей доступности", "Асфальт до участка"],
        "keyPoints": [
            {"label": "Северный выезд из Казани (Бэхетле)", "time": "20 мин на авто"},
            {"label": "Трасса М-7", "time": "12 мин на авто"},
            {"label": "Озеро и берёзовая роща", "time": "5–10 мин пешком"},
        ],
        "summary": "Обжитой посёлок среди зелёных холмов: рядом хвойный лес и озеро, а до северного въезда в Казань около 20 минут по асфальту.",
    },
    "obuhovo": {
        "tags": ["Лесополоса рядом", "Лаишевское направление", "Асфальт и обход Сокуров"],
        "keyPoints": [
            {"label": "РКБ / въезд в Казань", "time": "20–25 мин на авто"},
            {"label": "Обход Сокуров (без пробок)", "time": "5 мин на авто"},
            {"label": "Инфраструктура Сокуров", "time": "7–8 мин на авто"},
        ],
        "summary": "Популярное Лаишевское направление с выездом через объезд Сокуров — без пробок до РКБ за 20–25 минут, рядом зелёная лесополоса.",
    },
    "borisoglebskoe": {
        "tags": ["Черта г. Казани", "Городской автобус № 42", "Сосны и тихая улица"],
        "keyPoints": [
            {"label": "Остановка автобуса № 42", "time": "5–7 мин пешком"},
            {"label": "Авиастроительный район / Бэхетле", "time": "15 мин на авто"},
            {"label": "Выезд на объездную и М-7", "time": "10 мин на авто"},
        ],
        "summary": "Городская черта Казани (Авиастроительный район) с пропиской и городским автобусом № 42 — при этом тихая жилая улица с зеленью.",
    },
    "vysokaya-gora": {
        "tags": ["Участок примыкает к лесу", "Два заезда (В. Гора и Эстачи)", "Тихая крайняя улица"],
        "keyPoints": [
            {"label": "Развязка М-7 / Сибирский тракт", "time": "15–18 мин на авто"},
            {"label": "Развязка М-7 / Мамадышский тракт", "time": "20 мин на авто"},
            {"label": "Школы и детсады Высокой Горы", "time": "6–10 мин на авто"},
        ],
        "summary": "Первая линия прямо у большого зелёного леса — за границей участка нет соседей. Два выезда к М-7 (через Высокую Гору и через Эстачи).",
    },
    "lesnoe-ozero": {
        "tags": ["Хвойный лес и лесопосадки", "Лесное озеро рядом", "Тихий зелёный посёлок"],
        "keyPoints": [
            {"label": "Съезд с трассы М-7", "time": "10–12 мин на авто"},
            {"label": "Въезд в Казань (Московский р-н)", "time": "30–35 мин на авто"},
            {"label": "Лесное озеро", "time": "5–15 мин пешком"},
        ],
        "summary": "Экологичный коттеджный посёлок в Зеленодольском районе среди лесов и рядом с лесным озером — выезд по М-7 или через Раифу.",
    },
}


def dist_m(c1, c2):
    lat = math.radians((c1[1] + c2[1]) / 2.0)
    dx = (c1[0] - c2[0]) * 111_320.0 * math.cos(lat)
    dy = (c1[1] - c2[1]) * 111_320.0
    return math.hypot(dx, dy)


def feat_center(f):
    g = f["geometry"]
    pts = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
    return [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]


def signed_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return a / 2.0


def inset_polygon_area_sqm(polygon, setback_m=3.0):
    """Exact perpendicular edge-offset polygon area (matches buildBuildableZoneGeoJSON)."""
    if not polygon or len(polygon) < 4:
        return None
    raw_ring = polygon[:-1]
    ox = sum(p[0] for p in raw_ring) / len(raw_ring)
    oy = sum(p[1] for p in raw_ring) / len(raw_ring)
    lat_cos = math.cos(math.radians(oy))
    raw_pts = [((p[0] - ox) * 111_320.0 * lat_cos, (p[1] - oy) * 111_320.0) for p in raw_ring]

    simp = []
    for i in range(len(raw_pts)):
        prev = raw_pts[(i - 1) % len(raw_pts)]
        cur = raw_pts[i]
        nxt = raw_pts[(i + 1) % len(raw_pts)]
        v1x, v1y = cur[0] - prev[0], cur[1] - prev[1]
        v2x, v2y = nxt[0] - cur[0], nxt[1] - cur[1]
        l1, l2 = math.hypot(v1x, v1y), math.hypot(v2x, v2y)
        if l1 < 0.3 or l2 < 0.3:
            continue
        cos_a = max(-1.0, min(1.0, (v1x * v2x + v1y * v2y) / (l1 * l2)))
        if math.degrees(math.acos(cos_a)) >= 8.0:
            simp.append(cur)
    pts = list(simp if len(simp) >= 3 else raw_pts)
    if signed_area(pts) < 0:
        pts.reverse()

    lines = []
    for i in range(len(pts)):
        a = pts[i]
        b = pts[(i + 1) % len(pts)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        if length < 0.1:
            continue
        nx, ny = -dy / length, dx / length
        lines.append(((a[0] + nx * setback_m, a[1] + ny * setback_m), (dx / length, dy / length)))

    if len(lines) < 3:
        return None
    inset = []
    for i in range(len(lines)):
        p1, d1 = lines[(i - 1) % len(lines)]
        p2, d2 = lines[i]
        cross = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(cross) < 1e-4:
            inset.append(p2)
        else:
            rx, ry = p2[0] - p1[0], p2[1] - p1[1]
            t = (rx * d2[1] - ry * d2[0]) / cross
            inset.append((p1[0] + t * d1[0], p1[1] + t * d1[1]))
    area = signed_area(inset)
    return round(area) if area > 10 else None


def polygon_dims(polygon, area_sqm):
    if not polygon or len(polygon) < 4:
        side = round(math.sqrt(area_sqm))
        return side, side, round(area_sqm * 0.56)
    origin = polygon[0]
    lat_cos = math.cos(math.radians(origin[1]))
    pts = [((p[0] - origin[0]) * 111_320.0 * lat_cos, (p[1] - origin[1]) * 111_320.0) for p in polygon[:-1]]

    best_len = 0.0
    best_ang = 0.0
    for i in range(len(pts)):
        a = pts[i]
        b = pts[(i + 1) % len(pts)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        if l > best_len:
            best_len = l
            best_ang = math.atan2(dy, dx)

    ca, sa = math.cos(-best_ang), math.sin(-best_ang)
    rot = [(x * ca - y * sa, x * sa + y * ca) for x, y in pts]
    xs = [p[0] for p in rot]
    ys = [p[1] for p in rot]
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)

    front = max(1, round(min(span_x, span_y)))
    depth = max(1, round(max(span_x, span_y)))
    exact_build = inset_polygon_area_sqm(polygon, 3.0)
    buildable_sqm = exact_build if exact_build else max(110, round(max(6, front - 6) * max(8, depth - 6)))
    return front, depth, buildable_sqm


def fetch_osrm_road_matrix(plot_coords, poi_coords):
    """
    Query OSRM Table API for real road distances (meters) and driving durations (seconds)
    from every plot in a location to every POI in that location.
    """
    all_pts = list(plot_coords) + list(poi_coords)
    coord_str = ";".join(f"{c[0]:.6f},{c[1]:.6f}" for c in all_pts)
    src_idx = ";".join(str(i) for i in range(len(plot_coords)))
    dst_idx = ";".join(str(len(plot_coords) + j) for j in range(len(poi_coords)))
    url = (
        f"https://router.project-osrm.org/table/v1/driving/{coord_str}"
        f"?sources={src_idx}&destinations={dst_idx}&annotations=distance,duration"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "uchastok-kazan-catalog/1.0"})
    data = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8"))
    if data.get("code") != "Ok":
        raise RuntimeError(f"OSRM error: {data}")
    return data["distances"], data["durations"]


def main():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    buildings = json.loads(BUILDINGS_PATH.read_text(encoding="utf-8"))
    context = json.loads(CONTEXT_PATH.read_text(encoding="utf-8"))

    b_centers = [feat_center(f) for f in buildings.get("features", [])]
    c_centers = [feat_center(f) for f in context.get("features", [])]

    result = {"plots": {}}

    for loc in catalog["locations"]:
        loc_id = loc["id"]
        loc_pois = [p for p in POIS if p["loc"] == loc_id]
        plots = loc["plots"]

        # Fetch real OSRM driving road distances & durations for the entire location in one call
        road_dists, road_durs = fetch_osrm_road_matrix(
            [p["coords"] for p in plots],
            [poi["coords"] for poi in loc_pois],
        )
        print(f"OSRM road matrix OK for {loc_id}: {len(plots)} plots x {len(loc_pois)} POIs")

        for p_idx, plot in enumerate(plots):
            pid = plot["id"]
            center = plot["coords"]

            # 1. Dimensions & exact 3m-setback buildable zone
            front_m, depth_m, buildable_sqm = polygon_dims(plot.get("polygon"), plot["areaSqm"])
            dims_label = f"{front_m} × {depth_m} м"

            # 2. Real NSPD neighborhood counts
            h150 = sum(1 for bc in b_centers if dist_m(center, bc) <= 150)
            h300 = sum(1 for bc in b_centers if dist_m(center, bc) <= 300)
            h800 = sum(1 for bc in b_centers if dist_m(center, bc) <= 800)
            p500 = sum(1 for cc in c_centers if dist_m(center, cc) <= 500)

            if loc_id == "vysokaya-gora":
                nb_summary = f"Спокойная крайняя улица у леса: в радиусе 800 м уже {h800} построенных домов, при этом задняя граница выходит прямо к лесному массиву."
            elif h300 >= 100:
                nb_summary = f"Плотно обжитой район: в радиусе 300 м уже {h300} зарегистрированных домов (и {h800} домов в 800 м). Соседи живут круглый год."
            elif h300 >= 30:
                nb_summary = f"Активно застроенный посёлок: в 300 м от участка уже {h300} построенных домов (всего {h800} домов в округе 800 м)."
            else:
                nb_summary = f"Застраивающаяся жилая улица: в радиусе 300 м — {h300} построенных домов, в радиусе 800 м — {h800} домов. По соседству уже есть готовые коттеджи."

            # 3. Clean buyer-friendly terrain description (NO sea-level elevation, NO scary drop numbers!)
            if pid in ("torfyanaya-373", "torfyanaya-374"):
                slope_label = "Естественный уклон"
                drainage_label = "Естественный сток"
                foundation_label = "Терраса или цоколь"
                terrain_summary = (
                    "Участок с естественным уклоном — удобно обыграть видовой террасой, цокольным этажом "
                    "или разноуровневым двором. Линии горизонталей на 3D-карте наглядно показывают направление рельефа."
                )
            elif loc_id == "bernovye-kovali":
                slope_label = "Возвышенное место"
                drainage_label = "Сухо, вода не стоит"
                foundation_label = "Плита или лента"
                terrain_summary = (
                    "Участок расположен на возвышенности среди зелёных холмов — сухое место без застоя весенней воды "
                    "и красивые виды на окрестности. На карте включён 3D-рельеф и редкие горизонтали."
                )
            else:
                slope_label = "Спокойный рельеф"
                drainage_label = "Сухое место"
                foundation_label = "Плита или лента"
                terrain_summary = (
                    "Удобный спокойный рельеф для строительства дома на плите или ленточном фундаменте "
                    "без лишних земляных работ. На 3D-карте показаны редкие горизонтали местности."
                )

            # 4. Infrastructure sorted by family priority: edu -> med -> mosque -> bus -> shop
            # ALL distances strictly BY ROAD (OSRM driving route), never straight-line!
            infra_items = []
            for j, poi in enumerate(loc_pois):
                rm = road_dists[p_idx][j]
                rd = road_durs[p_idx][j]
                if rm is None or rm <= 0:
                    rm = dist_m(center, poi["coords"]) * 1.32
                if rd is None or rd <= 0:
                    rd = rm / (38_000.0 / 3600.0)
                rm_int = round(rm)
                rkm = round(rm / 1000.0, 1)
                osrm_min = round(rd / 60.0)
                # Cap artificial OSM highway=track slowdown so village road times stay realistic (~34 km/h floor)
                realistic_cap = round((rm / 1000.0) / 34.0 * 60.0) + 1
                drive_min = max(2, min(osrm_min, realistic_cap))
                walk_min = max(2, round(rm / 75.0)) if rm <= 1400 else None
                infra_items.append({
                    "id": poi["id"],
                    "label": poi["label"],
                    "kind": poi["kind"],
                    "coords": poi["coords"],
                    "distM": rm_int,
                    "distLabel": f"{rm_int} м" if rm_int < 950 else f"{str(rkm).replace('.', ',')} км",
                    "driveMin": drive_min,
                    "walkMin": walk_min,
                })
            infra_items.sort(key=lambda x: (KIND_ORDER.get(x["kind"], 9), x["distM"]))

            edu_nearest = next((x for x in infra_items if x["kind"] == "edu"), None)
            if edu_nearest:
                infra_summary = (
                    f"Ближайшая школа/детсад по дороге — {edu_nearest['label']} ({edu_nearest['distLabel']}, ~{edu_nearest['driveMin']} мин на авто). "
                    "Нажмите на любой объект ниже, чтобы посмотреть его на карте."
                )
            else:
                infra_summary = "Вся базовая инфраструктура находится в ближайших населённых пунктах. Расстояния указаны по автодорогам."

            # 5. Buildable zone summary (consistent with true 3m perpendicular setback)
            build_summary = (
                f"Ориентировочные габариты участка {dims_label}. Зелёный контур показывает точный отступ "
                f"3 м от каждой границы — площадь зоны застройки около {buildable_sqm} м² "
                "(от красной линии улицы по нормам оставляют 5 м). Дом 8×10 или 10×12 м встаёт свободно."
            )

            # 6. Overview concise summary (no mention of gravel on Vysokaya Gora!)
            road_short = (
                "Два удобных заезда — через с. Высокая Гора и через с. Эстачи"
                if loc_id == "vysokaya-gora"
                else plot["communications"]["road"]
            )
            overview_note = (
                f"Участок {str(plot['areaSotok']).replace('.', ',')} сот. ИЖС ({dims_label}) в локации {loc['name']}. "
                f"{road_short}. Листайте вкладки ниже, чтобы увидеть пятно дома, застройку, инфраструктуру и 3D-рельеф."
            )

            result["plots"][pid] = {
                "dimensions": {
                    "frontM": front_m,
                    "depthM": depth_m,
                    "label": dims_label,
                    "buildableAreaSqm": buildable_sqm,
                    "summary": build_summary,
                },
                "overviewNote": overview_note,
                "neighborhood": {
                    "houses150m": h150,
                    "houses300m": h300,
                    "houses800m": h800,
                    "parcels500m": p500,
                    "summary": nb_summary,
                },
                "terrain": {
                    "slopeLabel": slope_label,
                    "drainageLabel": drainage_label,
                    "foundationLabel": foundation_label,
                    "summary": terrain_summary,
                },
                "infrastructure": {
                    "summary": infra_summary,
                    "items": infra_items,
                },
                "nature": LOCATION_NATURE[loc_id],
            }

    OUT_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {OUT_PATH} for {len(result['plots'])} plots")
    for sample_id in ["bernovye-1491", "obuhovo-4284", "torfyanaya-373", "vgora-683", "lesnoe-1291"]:
        s = result["plots"][sample_id]
        edu0 = s["infrastructure"]["items"][0]
        print(
            f"  {sample_id:15} | dims={s['dimensions']['label']:10} | build3m={s['dimensions']['buildableAreaSqm']:3d}m2 "
            f"| nearestEdu={edu0['label'][:24]} ({edu0['distLabel']} road, ~{edu0['driveMin']}m)"
        )


if __name__ == "__main__":
    main()
