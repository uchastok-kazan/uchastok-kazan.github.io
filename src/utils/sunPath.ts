/**
 * Lightweight solar azimuth calculator for Kazan latitude (~55.8°N, summer day)
 * and GeoJSON builder for the interactive "Ход солнца" overlay on satellite maps.
 */

const DEG = Math.PI / 180;

/**
 * Returns solar azimuth in degrees clockwise from North (0=N, 90=E, 180=S, 270=W)
 * and elevation angle for Kazan (lat ~55.8°N) on a typical June/July day.
 */
export function getSunPositionKazan(hourLocal: number, latDeg = 55.85): {
  azimuthDeg: number;
  elevationDeg: number;
  label: string;
} {
  // Kazan solar noon in summer is around 12:45 MSK
  const solarHour = hourLocal - 12.75;
  const hourAngle = solarHour * 15 * DEG;
  const decl = 21.5 * DEG; // June/July solar declination
  const lat = latDeg * DEG;

  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const cosAz = (Math.sin(decl) - Math.sin(alt) * Math.sin(lat)) / (Math.cos(alt) * Math.cos(lat) || 1e-6);
  let az = Math.acos(Math.max(-1, Math.min(1, cosAz))) / DEG;
  if (hourAngle > 0) az = 360 - az;

  let label = 'День';
  if (hourLocal <= 7.5) label = 'Рассвет · восток';
  else if (hourLocal <= 10.5) label = 'Утро · юго-восток';
  else if (hourLocal <= 14.5) label = 'Полдень · юг';
  else if (hourLocal <= 17.5) label = 'После обеда · юго-запад';
  else label = 'Закат · запад';

  return {
    azimuthDeg: az,
    elevationDeg: alt / DEG,
    label,
  };
}

function offsetMeters(center: [number, number], azimuthDeg: number, radiusM: number): [number, number] {
  const [lon, lat] = center;
  const rad = azimuthDeg * DEG;
  const dLat = (radiusM * Math.cos(rad)) / 111_320;
  const dLon = (radiusM * Math.sin(rad)) / (111_320 * Math.cos(lat * DEG));
  return [lon + dLon, lat + dLat];
}

type LineFeatureCollection = {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
  }>;
};

export function buildSunOverlayGeoJSON(
  center: [number, number],
  hourLocal: number,
  radiusM = 88
): {
  arc: LineFeatureCollection;
  ray: LineFeatureCollection;
  sunPoint: [number, number];
  sunrisePoint: [number, number];
  noonPoint: [number, number];
  sunsetPoint: [number, number];
} {
  const arcCoords: [number, number][] = [];
  for (let h = 4.5; h <= 21.0; h += 0.5) {
    const pos = getSunPositionKazan(h, center[1]);
    arcCoords.push(offsetMeters(center, pos.azimuthDeg, radiusM));
  }

  const cur = getSunPositionKazan(hourLocal, center[1]);
  const sunPoint = offsetMeters(center, cur.azimuthDeg, radiusM);
  const sunrisePoint = offsetMeters(center, getSunPositionKazan(5.0, center[1]).azimuthDeg, radiusM * 1.12);
  const noonPoint = offsetMeters(center, getSunPositionKazan(12.75, center[1]).azimuthDeg, radiusM * 1.12);
  const sunsetPoint = offsetMeters(center, getSunPositionKazan(20.5, center[1]).azimuthDeg, radiusM * 1.12);

  return {
    arc: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: arcCoords },
        },
      ],
    },
    ray: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [sunPoint, center] },
        },
      ],
    },
    sunPoint,
    sunrisePoint,
    noonPoint,
    sunsetPoint,
  };
}

export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface UserDriveRoute {
  coords: [number, number][];
  distanceKm: number;
  durationMin: number;
  isDirectFallback?: boolean;
  fromLabel?: string;
  from: [number, number];
  to: [number, number];
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = (b[1] - a[1]) * DEG;
  const dLon = (b[0] - a[0]) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * DEG) * Math.cos(b[1] * DEG) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export async function fetchDriveRoute(
  from: [number, number],
  to: [number, number]
): Promise<UserDriveRoute> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3800);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: [number, number][] };
        }>;
      };
      const route = json.routes?.[0];
      if (route?.geometry?.coordinates?.length) {
        return {
          coords: route.geometry.coordinates,
          distanceKm: Math.max(0.1, Math.round((route.distance / 1000) * 10) / 10),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
          from,
          to,
        };
      }
    }
  } catch {
    // Fallback below
  }

  const straightKm = Math.max(0.2, Math.round(haversineKm(from, to) * 10) / 10);
  const estRoadKm = Math.round(straightKm * 1.25 * 10) / 10;
  return {
    coords: [from, to],
    distanceKm: estRoadKm,
    durationMin: Math.max(2, Math.round((estRoadKm / 48) * 60)),
    isDirectFallback: true,
    from,
    to,
  };
}
