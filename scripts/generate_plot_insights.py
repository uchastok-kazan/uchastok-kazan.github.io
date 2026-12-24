import json
import math
import urllib.request
from pathlib import Path

ROOT = Path(r"D:\pro\26 12 17 katalog-uchastkov")
CATALOG_PATH = ROOT / "public" / "catalog-data.json"
BUILDINGS_PATH = ROOT / "public" / "cadastral-buildings.geojson"
CONTEXT_PATH = ROOT / "public" / "cadastral-context.geojson"
OUT_PATH = ROOT / "public" / "plot-insights.json"

# 100% verified POIs (reverse-geocoded to exact official building addresses; see docs/Инфраструктура и школы по локациям.md)
# Shared IDs across neighboring locations (e.g. avia-sch147) keep map pins deduplicated.
POIS = [
    # === 1. Борисоглебское (ул. Торфяная, Авиастроительный р-н Казани) ===
    {"id": "avia-sch147", "loc": "borisoglebskoe", "label": "Школа № 147 (Кадышево)", "kind": "edu", "coords": [49.135692, 55.897911]},
    {"id": "avia-sch60", "loc": "borisoglebskoe", "label": "Школа № 60 (Сухая Река)", "kind": "edu", "coords": [49.083061, 55.877465]},
    {"id": "avia-sch62", "loc": "borisoglebskoe", "label": "Школа № 62 (ул. Симонова)", "kind": "edu", "coords": [49.094304, 55.864101]},
    {"id": "avia-gym33", "loc": "borisoglebskoe", "label": "Гимназия № 33 (ул. Симонова)", "kind": "edu", "coords": [49.084803, 55.865375]},
    {"id": "avia-lic145", "loc": "borisoglebskoe", "label": "Лицей № 145 (ул. Дементьева)", "kind": "edu", "coords": [49.101934, 55.857625]},
    {"id": "avia-ds22", "loc": "borisoglebskoe", "label": "Детский сад № 22 (Кадышево)", "kind": "edu", "coords": [49.136114, 55.899198]},
    {"id": "avia-ds20", "loc": "borisoglebskoe", "label": "Детский сад № 20 (ул. Симонова)", "kind": "edu", "coords": [49.096492, 55.863466]},
    {"id": "avia-ds141", "loc": "borisoglebskoe", "label": "Детский сад № 141 (ул. Максимова)", "kind": "edu", "coords": [49.095041, 55.859757]},
    {"id": "avia-ds123", "loc": "borisoglebskoe", "label": "Детский сад № 123 (ул. Тэцевская)", "kind": "edu", "coords": [49.079192, 55.85008]},
    {"id": "bor-amb3", "loc": "borisoglebskoe", "label": "Врачебная амбулатория № 3 (Кадышево)", "kind": "med", "coords": [49.13302, 55.900017]},
    {"id": "bor-dgkb7", "loc": "borisoglebskoe", "label": "Детская поликлиника № 2 (ДГКБ № 7)", "kind": "med", "coords": [49.09155, 55.868013]},
    {"id": "bor-bus42", "loc": "borisoglebskoe", "label": "Конечная авт. № 42", "kind": "bus", "coords": [49.148216, 55.879588]},
    {"id": "bor-5ka", "loc": "borisoglebskoe", "label": "Пятёрочка (ул. Шоссейная)", "kind": "shop", "coords": [49.127336, 55.876723]},

    # === 2. д. Берновые Ковали (Шигали, Озёрный, Бишня, Сухая Река, Авиастроительный) ===
    {"id": "ber-sch-ozer", "loc": "bernovye-kovali", "label": "Средняя школа (п. Озёрный)", "kind": "edu", "coords": [49.038429, 55.942291]},
    {"id": "ber-sch-bishnya", "loc": "bernovye-kovali", "label": "Бишнинская школа и детсад (с. Бишня)", "kind": "edu", "coords": [48.932602, 55.998013]},
    {"id": "avia-sch60", "loc": "bernovye-kovali", "label": "Школа № 60 (Сухая Река)", "kind": "edu", "coords": [49.083061, 55.877465]},
    {"id": "avia-gym33", "loc": "bernovye-kovali", "label": "Гимназия № 33 (Авиастроительный)", "kind": "edu", "coords": [49.084803, 55.865375]},
    {"id": "ber-ds-aygul", "loc": "bernovye-kovali", "label": "Детский сад «Айгуль» (Шигали)", "kind": "edu", "coords": [49.039407, 55.968404]},
    {"id": "ber-ds-balachak", "loc": "bernovye-kovali", "label": "Детский сад «Балачак» (Шигали)", "kind": "edu", "coords": [49.012335, 55.971174]},
    {"id": "ber-bus", "loc": "bernovye-kovali", "label": "Остановка «Берновые Ковали» (авт. № 93)", "kind": "bus", "coords": [49.041767, 55.986998]},
    {"id": "ber-magnit", "loc": "bernovye-kovali", "label": "Магазин «Магнит» по дороге", "kind": "shop", "coords": [49.036709, 55.970483]},

    # === 3. д. Обухово (Обухово, Сокуры, Кирби, Каипы, Большие Кабаны — только ближайшие до 20 км) ===
    {"id": "obu-school", "loc": "obuhovo", "label": "Лицей им. Г.Р. Державина (Сокуры)", "kind": "edu", "coords": [49.393224, 55.620064]},
    {"id": "obu-sch-kirbi", "loc": "obuhovo", "label": "Кирбинская школа (с. Кирби)", "kind": "edu", "coords": [49.31702, 55.561254]},
    {"id": "obu-sch-bkaban", "loc": "obuhovo", "label": "Большекабанская школа (Б. Кабаны)", "kind": "edu", "coords": [49.308449, 55.650236]},
    {"id": "obu-kinder", "loc": "obuhovo", "label": "Детский сад «Ромашка» (Сокуры)", "kind": "edu", "coords": [49.389408, 55.620887]},
    {"id": "obu-ds-kaipy", "loc": "obuhovo", "label": "Детский сад «Теремок» (д. Каипы)", "kind": "edu", "coords": [49.478628, 55.57698]},
    {"id": "obu-ds-bkaban", "loc": "obuhovo", "label": "Детский сад «Ладушки» (Б. Кабаны)", "kind": "edu", "coords": [49.3001, 55.651998]},
    {"id": "obu-pharm", "loc": "obuhovo", "label": "Аптека «Апрель» (Обухово)", "kind": "med", "coords": [49.434214, 55.614271]},
    {"id": "obu-bus", "loc": "obuhovo", "label": "Остановка «Обухово»", "kind": "bus", "coords": [49.418636, 55.609421]},
    {"id": "obu-5ka-1", "loc": "obuhovo", "label": "Пятёрочка (Обухово)", "kind": "shop", "coords": [49.434506, 55.614105]},

    # === 4. с. Высокая Гора (с. Высокая Гора, ст. Высокая Гора, д. Эстачи) ===
    {"id": "vg-school3", "loc": "vysokaya-gora", "label": "Школа № 3 (Высокая Гора)", "kind": "edu", "coords": [49.319279, 55.916686]},
    {"id": "vg-school5", "loc": "vysokaya-gora", "label": "Школа № 5 им. братьев Максуди", "kind": "edu", "coords": [49.328292, 55.894311]},
    {"id": "vg-school4", "loc": "vysokaya-gora", "label": "Школа № 4 им. Г. Баруди", "kind": "edu", "coords": [49.326641, 55.90545]},
    {"id": "vg-school6", "loc": "vysokaya-gora", "label": "Школа № 6 им. Х. Габаши", "kind": "edu", "coords": [49.313788, 55.890281]},
    {"id": "vg-sch1", "loc": "vysokaya-gora", "label": "Школа № 1 (ст. Высокая Гора)", "kind": "edu", "coords": [49.306393, 55.93286]},
    {"id": "vg-ds-belekech", "loc": "vysokaya-gora", "label": "Детский сад «Бэлэкэч»", "kind": "edu", "coords": [49.320064, 55.915905]},
    {"id": "vg-kinder", "loc": "vysokaya-gora", "label": "Детский сад «Сандугач»", "kind": "edu", "coords": [49.327606, 55.906594]},
    {"id": "vg-ds-turgay", "loc": "vysokaya-gora", "label": "Детский сад «Тургай»", "kind": "edu", "coords": [49.293885, 55.929899]},
    {"id": "est-kinder", "loc": "vysokaya-gora", "label": "Детский сад «Шаян» (Эстачи)", "kind": "edu", "coords": [49.352792, 55.871214]},
    {"id": "vg-5ka", "loc": "vysokaya-gora", "label": "Пятёрочка (В. Гора)", "kind": "shop", "coords": [49.319963, 55.906064]},

    # === 5. КП «Лесное Озеро» (Большие Ключи, Большие Кургузи, Большие Яки, Бело-Безводное — до 12.5 км) ===
    {"id": "les-school-bk", "loc": "lesnoe-ozero", "label": "Большеключинская СОШ", "kind": "edu", "coords": [48.80694, 55.98169]},
    {"id": "les-school-kurg", "loc": "lesnoe-ozero", "label": "Кургузинская школа", "kind": "edu", "coords": [48.840687, 56.01433]},
    {"id": "les-school-yaki", "loc": "lesnoe-ozero", "label": "Большеякинская школа", "kind": "edu", "coords": [48.79694, 56.0205]},
    {"id": "les-sch-raifa", "loc": "lesnoe-ozero", "label": "Раифская СОШ (Бело-Безводное)", "kind": "edu", "coords": [48.762548, 55.921981]},
    {"id": "les-kinder", "loc": "lesnoe-ozero", "label": "Детский сад № 28 «Рябинка» (Б. Ключи)", "kind": "edu", "coords": [48.806218, 55.980211]},
    {"id": "les-ds-altynchech", "loc": "lesnoe-ozero", "label": "Детский сад № 48 «Алтынчеч» (Б. Кургузи)", "kind": "edu", "coords": [48.840687, 56.01433]},
    {"id": "les-ds-chulpan", "loc": "lesnoe-ozero", "label": "Детский сад № 49 «Чулпан» (Б. Яки)", "kind": "edu", "coords": [48.79694, 56.0205]},
    {"id": "les-ds-elochka", "loc": "lesnoe-ozero", "label": "Детский сад № 29 «Ёлочка» (Бело-Безводное)", "kind": "edu", "coords": [48.765568, 55.919725]},
    {"id": "les-pharm", "loc": "lesnoe-ozero", "label": "Аптека и амбулатория (Б. Ключи)", "kind": "med", "coords": [48.814406, 55.980771]},
    {"id": "les-bus-bk", "loc": "lesnoe-ozero", "label": "Остановка (Большие Ключи)", "kind": "bus", "coords": [48.808831, 55.980546]},
    {"id": "les-5ka", "loc": "lesnoe-ozero", "label": "Пятёрочка (Большие Ключи)", "kind": "shop", "coords": [48.804564, 55.980988]},
]

KIND_ORDER = {"edu": 0, "med": 1, "bus": 2, "shop": 3}

LOCATION_NATURE_SPOTS = {
    "bernovye-kovali": [
        {"id": "nat-ber-forest", "label": "Зелёный лесной массив", "kind": "forest", "coords": [49.035, 56.004]},
        {"id": "nat-ber-river", "label": "Речка Солонка", "kind": "water", "coords": [49.046574, 55.991853]},
        {"id": "nat-ber-lake", "label": "Озеро у с. Шигали", "kind": "water", "coords": [49.0645, 55.9615]},
    ],
    "obuhovo": [
        {"id": "nat-obu-forest", "label": "Зелёная лесополоса", "kind": "forest", "coords": [49.442, 55.631]},
        {"id": "nat-obu-mesha", "label": "Река Мёша (берег у Обухово)", "kind": "water", "coords": [49.476757, 55.625282]},
        {"id": "nat-obu-mesha2", "label": "Река Мёша (у Сокуров)", "kind": "water", "coords": [49.423, 55.603]},
    ],
    "borisoglebskoe": [
        {"id": "nat-bor-kazanka", "label": "Река Казанка (пойма)", "kind": "water", "coords": [49.170, 55.854]},
        {"id": "nat-bor-bigblue", "label": "Большое Голубое озеро", "kind": "water", "coords": [49.156763, 55.904652]},
        {"id": "nat-bor-smallblue", "label": "Малое Голубое озеро", "kind": "water", "coords": [49.181148, 55.916374]},
    ],
    "vysokaya-gora": [
        {"id": "nat-vg-forest", "label": "Лесной массив за участком", "kind": "forest", "coords": [49.37224, 55.921]},
        {"id": "nat-vg-lake", "label": "Озеро у Высокой Горы", "kind": "water", "coords": [49.336, 55.919]},
        {"id": "nat-vg-kazanka", "label": "Река Казанка", "kind": "water", "coords": [49.3025, 55.975361]},
    ],
    "lesnoe-ozero": [
        {"id": "nat-les-lake", "label": "Лесное озеро (в посёлке)", "kind": "water", "coords": [48.840408, 55.983307]},
        {"id": "nat-les-raifa-res", "label": "Раифский заповедник", "kind": "forest", "coords": [48.819493, 55.911909]},
        {"id": "nat-les-raifa-lake", "label": "Раифское озеро", "kind": "water", "coords": [48.726204, 55.903969]},
    ],
}

LOCATION_NATURE = {
    "bernovye-kovali": {
        "tags": ["Лесной массив рядом", "Озеро в посёлке", "Автобус № 93 до Казани"],
        "keyPoints": [
            {"label": "Северный выезд из Казани (Бэхетле)", "time": "20 мин на авто"},
            {"label": "Трасса М-7", "time": "12 мин на авто"},
            {"label": "Озеро и лесной массив", "time": "5–10 мин пешком"},
        ],
        "summary": "Обжитой посёлок среди зелёных холмов: рядом смешанный лес и озеро, ходит прямой автобус № 93 до Авиастроительного района, а до въезда в Казань около 20 минут по асфальту.",
    },
    "obuhovo": {
        "tags": ["Лесополоса рядом", "Река Мёша неподалёку", "Обход Сокуров без пробок"],
        "keyPoints": [
            {"label": "РКБ / въезд в Казань", "time": "20–25 мин на авто"},
            {"label": "Обход Сокуров (без пробок)", "time": "5 мин на авто"},
            {"label": "Магазины и аптека в Обухово", "time": "4 мин на авто"},
        ],
        "summary": "Популярное Лаишевское направление с выездом через объезд Сокуров — без пробок до РКБ за 20–25 минут, рядом зелёная лесополоса и просторные поля.",
    },
    "borisoglebskoe": {
        "tags": ["Река Казанка рядом", "Голубые озёра · 10 мин", "Черта г. Казани"],
        "keyPoints": [
            {"label": "Природный заказник «Голубые озёра»", "time": "10 мин на авто"},
            {"label": "Река Казанка", "time": "5–7 мин на авто"},
            {"label": "Остановка автобуса № 42", "time": "5–7 мин пешком"},
            {"label": "Авиастроительный район / Бэхетле", "time": "10–15 мин на авто"},
        ],
        "summary": "Городская черта Казани (Авиастроительный район) с пропиской и городским автобусом № 42. Рядом река Казанка и природный заказник «Голубые озёра» — места для прогулок и отдыха у воды в 10 минутах от дома.",
    },
    "vysokaya-gora": {
        "tags": ["Участок примыкает к лесу", "Два заезда (В. Гора и Эстачи)", "Тихая крайняя улица"],
        "keyPoints": [
            {"label": "Развязка М-7 / Сибирский тракт", "time": "15–18 мин на авто"},
            {"label": "Развязка М-7 / Мамадышский тракт", "time": "20 мин на авто"},
            {"label": "Школы и детсады Высокой Горы", "time": "10–13 мин на авто"},
        ],
        "summary": "Первая линия прямо у большого зелёного леса — за границей участка нет соседей. Два выезда к М-7: через с. Высокая Гора и через д. Эстачи.",
    },
    "lesnoe-ozero": {
        "tags": ["Лес и лесопосадки вокруг", "Лесное озеро в посёлке", "Раифа · 15 мин на авто"],
        "keyPoints": [
            {"label": "Лесное озеро", "time": "5–15 мин пешком"},
            {"label": "Раифский заповедник", "time": "15 мин на авто"},
            {"label": "Съезд с трассы М-7", "time": "10–12 мин на авто"},
        ],
        "summary": "Тихий зелёный коттеджный посёлок в Зеленодольском районе среди смешанного леса и рядом с лесным озером; в 15 минутах — Раифский заповедник, удобный выезд по трассе М-7.",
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

            # 3. Clean buyer-friendly terrain description (NO sea-level elevation, NO drop meters, NO "горизонтали"!)
            if pid in ("torfyanaya-373", "torfyanaya-374"):
                slope_label = "Естественный уклон"
                drainage_label = "Естественный сток"
                foundation_label = "Терраса или цоколь"
                terrain_summary = (
                    "Участок с естественным уклоном — удобно обыграть видовой террасой, цокольным этажом "
                    "или разноуровневым двором."
                )
            elif loc_id == "bernovye-kovali":
                slope_label = "Возвышенное место"
                drainage_label = "Сухо, вода не стоит"
                foundation_label = "Плита или лента"
                terrain_summary = (
                    "Участок расположен на возвышенности среди зелёных холмов — сухое место без застоя весенней воды "
                    "и красивые виды на окрестности."
                )
            else:
                slope_label = "Спокойный рельеф"
                drainage_label = "Сухое место"
                foundation_label = "Плита или лента"
                terrain_summary = (
                    "Удобный спокойный рельеф для строительства дома на плите или ленточном фундаменте "
                    "без лишних земляных работ."
                )

            # 4. Infrastructure strictly BY ROAD (OSRM driving route), family-first order: edu -> med -> bus -> shop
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

            edu_count = sum(1 for x in infra_items if x["kind"] == "edu")
            edu_nearest = next((x for x in infra_items if x["kind"] == "edu"), None)
            if edu_nearest:
                infra_summary = (
                    f"На выбор {edu_count} школ и детских садов по пути (ближайший — {edu_nearest['label']}, "
                    f"{edu_nearest['distLabel']} по дороге, ~{edu_nearest['driveMin']} мин на авто). "
                    "Нажмите на любой объект, чтобы увидеть его на карте."
                )
            else:
                infra_summary = "Расстояния указаны по автодорогам. Нажмите на объект, чтобы увидеть его на карте."

            # 5. Buildable zone summary (true 3m perpendicular setback)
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

            # Build verified clickable nature spots (lakes, rivers, forests) for "Природа" tab
            nat_spots = []
            for sp in LOCATION_NATURE_SPOTS.get(loc_id, []):
                dm = dist_m(center, sp["coords"])
                dm_int = round(dm)
                dkm = round(dm / 1000.0, 1)
                if dm_int < 250:
                    d_lbl = "рядом"
                elif dm_int < 950:
                    d_lbl = f"~{round(dm_int / 50) * 50} м"
                else:
                    d_lbl = f"~{str(dkm).replace('.', ',')} км"
                nat_spots.append({
                    "id": sp["id"],
                    "label": sp["label"],
                    "kind": sp["kind"],
                    "coords": sp["coords"],
                    "distLabel": d_lbl,
                })
            nat_block = dict(LOCATION_NATURE[loc_id])
            nat_block["spots"] = nat_spots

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
                "nature": nat_block,
            }

    OUT_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {OUT_PATH} for {len(result['plots'])} plots")
    for sample_id in ["bernovye-1491", "obuhovo-4284", "torfyanaya-373", "vgora-683", "lesnoe-1291"]:
        s = result["plots"][sample_id]
        edus = [x for x in s["infrastructure"]["items"] if x["kind"] == "edu"]
        print(
            f"  {sample_id:15} | edu={len(edus)} | nearest={edus[0]['label']} ({edus[0]['distLabel']}, {edus[0]['driveMin']}m)"
        )


if __name__ == "__main__":
    main()
