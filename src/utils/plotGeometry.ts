/**
 * Geodesic polygon helpers for plot edge lengths (in meters)
 * and real-scale 3D house footprint placement on satellite maps.
 */

const DEG = Math.PI / 180;

export interface PolygonEdgeDim {
  midpoint: [number, number];
  lengthM: number;
  label: string;
}

function toLocalMeters(pt: [number, number], origin: [number, number]): [number, number] {
  const latCos = Math.cos(origin[1] * DEG);
  return [
    (pt[0] - origin[0]) * 111_320 * latCos,
    (pt[1] - origin[1]) * 111_320,
  ];
}

function fromLocalMeters(xy: [number, number], origin: [number, number]): [number, number] {
  const latCos = Math.cos(origin[1] * DEG);
  return [
    origin[0] + xy[0] / (111_320 * latCos),
    origin[1] + xy[1] / 111_320,
  ];
}

/**
 * Simplify tiny nearly-collinear vertices along cadastral boundaries
 * and return clean edge lengths in meters for every major side of a plot.
 */
export function getPolygonEdgeDimensions(polygon: [number, number][]): PolygonEdgeDim[] {
  if (polygon.length < 4) return [];
  const ring = polygon.slice(0, -1); // drop closing duplicate vertex
  if (ring.length < 3) return [];

  const origin = ring[0];
  const pts = ring.map((p) => toLocalMeters(p, origin));

  // Merge consecutive nearly-collinear edges (< 12 degrees turn) so each logical side shows one clean length
  const corners: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = cur[0] - prev[0];
    const v1y = cur[1] - prev[1];
    const v2x = next[0] - cur[0];
    const v2y = next[1] - cur[1];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 0.2 || len2 < 0.2) continue;
    const cosAngle = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
    const turnDeg = Math.acos(cosAngle) / DEG;
    if (turnDeg >= 12) {
      corners.push(cur);
    }
  }

  const usePts = corners.length >= 3 ? corners : pts;
  const dims: PolygonEdgeDim[] = [];
  for (let i = 0; i < usePts.length; i++) {
    const a = usePts[i];
    const b = usePts[(i + 1) % usePts.length];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (dist < 3.0) continue; // skip tiny corner notches
    const midXY: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const rounded = dist >= 10 ? Math.round(dist) : Math.round(dist * 10) / 10;
    dims.push({
      midpoint: fromLocalMeters(midXY, origin),
      lengthM: dist,
      label: `${String(rounded).replace('.', ',')} м`,
    });
  }
  return dims;
}

/**
 * Returns the orientation angle (in degrees) of the longest edge of the plot
 * so the house footprint (whose length runs along local Y) starts strictly
 * parallel to the long boundary fence.
 */
export function getPlotPrincipalAngle(polygon?: [number, number][]): number {
  if (!polygon || polygon.length < 4) return 0;
  const origin = polygon[0];
  let bestLen = 0;
  let bestAngle = 0;
  for (let i = 0; i < polygon.length - 1; i++) {
    const a = toLocalMeters(polygon[i], origin);
    const b = toLocalMeters(polygon[i + 1], origin);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      // Local house length lies along +Y (angle 90 deg from +X), so subtract 90 deg
      bestAngle = Math.atan2(dy, dx) / DEG - 90;
    }
  }
  // Normalize into [-90, 90) so terrace/roof orientation stays consistent
  let norm = ((bestAngle % 180) + 180) % 180;
  if (norm >= 90) norm -= 180;
  return Math.round(norm);
}

export interface HousePreset {
  id: '8x10' | '10x12' | '12x14';
  label: string;
  areaLabel: string;
  widthM: number;
  lengthM: number;
}

export const HOUSE_PRESETS: HousePreset[] = [
  { id: '8x10', label: '8×10 м', areaLabel: '~80 м²', widthM: 8, lengthM: 10 },
  { id: '10x12', label: '10×12 м', areaLabel: '~120 м²', widthM: 10, lengthM: 12 },
  { id: '12x14', label: '12×14 м', areaLabel: '~168 м²', widthM: 12, lengthM: 14 },
];

type HouseFeatureCollection = {
  type: 'FeatureCollection';
  features: Array<
    | {
        type: 'Feature';
        properties: { part: 'house' | 'terrace' };
        geometry: {
          type: 'Polygon';
          coordinates: [number, number][][];
        };
      }
    | {
        type: 'Feature';
        properties: { part: 'ridge' };
        geometry: {
          type: 'LineString';
          coordinates: [number, number][];
        };
      }
  >;
};

function rotateLocalPoint(
  center: [number, number],
  x: number,
  y: number,
  angleDeg: number
): [number, number] {
  const rad = angleDeg * DEG;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return fromLocalMeters([x * cos - y * sin, x * sin + y * cos], center);
}

function makeRotatedRect(
  center: [number, number],
  cxM: number,
  cyM: number,
  wM: number,
  lM: number,
  angleDeg: number
): [number, number][] {
  const hw = wM / 2;
  const hl = lM / 2;
  const localCorners: [number, number][] = [
    [cxM - hw, cyM - hl],
    [cxM + hw, cyM - hl],
    [cxM + hw, cyM + hl],
    [cxM - hw, cyM + hl],
    [cxM - hw, cyM - hl],
  ];
  return localCorners.map(([x, y]) => rotateLocalPoint(center, x, y, angleDeg));
}

/**
 * Builds a flat, real-scale top-down architectural house + front vestibule (тамбур)
 * + full-width rear terrace GeoJSON centered on the plot.
 * Front (+Y) faces the street; rear (-Y) faces the backyard.
 */
export function buildHouseFootprintGeoJSON(
  center: [number, number],
  widthM: number,
  lengthM: number,
  angleDeg: number
): HouseFeatureCollection {
  const houseRing = makeRotatedRect(center, 0, 0, widthM, lengthM, angleDeg);

  // Front entrance vestibule (тамбур) facing the street (+Y)
  const tambourDepth = 1.6;
  const tambourWidth = Math.max(2.6, Math.min(3.4, widthM * 0.38));
  const tambourRing = makeRotatedRect(
    center,
    0,
    lengthM / 2 + tambourDepth / 2,
    tambourWidth,
    tambourDepth,
    angleDeg
  );

  // Full-width rear terrace (2.4m deep) along the backyard side (-Y)
  const terraceDepth = 2.4;
  const terraceWidth = widthM;
  const terraceRing = makeRotatedRect(
    center,
    0,
    -(lengthM / 2 + terraceDepth / 2),
    terraceWidth,
    terraceDepth,
    angleDeg
  );

  // Subtle architectural ridge line along the longer axis of the house
  const ridgeLine: [number, number][] =
    lengthM >= widthM
      ? [
          rotateLocalPoint(center, 0, -lengthM / 2, angleDeg),
          rotateLocalPoint(center, 0, lengthM / 2, angleDeg),
        ]
      : [
          rotateLocalPoint(center, -widthM / 2, 0, angleDeg),
          rotateLocalPoint(center, widthM / 2, 0, angleDeg),
        ];

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { part: 'house' },
        geometry: { type: 'Polygon', coordinates: [houseRing] },
      },
      {
        type: 'Feature',
        properties: { part: 'terrace' },
        geometry: { type: 'Polygon', coordinates: [tambourRing] },
      },
      {
        type: 'Feature',
        properties: { part: 'terrace' },
        geometry: { type: 'Polygon', coordinates: [terraceRing] },
      },
      {
        type: 'Feature',
        properties: { part: 'ridge' },
        geometry: { type: 'LineString', coordinates: ridgeLine },
      },
    ],
  };
}

/**
 * Computes an exact perpendicular inward-offset polygon inside the plot boundary
 * representing the buildable zone (true geometric setbackM meters from every side).
 */
export function buildBuildableZoneGeoJSON(
  polygon?: [number, number][],
  setbackM = 3.0
): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  }>;
} {
  if (!polygon || polygon.length < 4) {
    return { type: 'FeatureCollection', features: [] };
  }
  const rawRing = polygon.slice(0, -1);
  if (rawRing.length < 3) return { type: 'FeatureCollection', features: [] };

  const origin: [number, number] = [
    rawRing.reduce((s, p) => s + p[0], 0) / rawRing.length,
    rawRing.reduce((s, p) => s + p[1], 0) / rawRing.length,
  ];
  const rawPts = rawRing.map((p) => toLocalMeters(p, origin));

  // Merge nearly-collinear cadastral micro-vertices (< 8 deg turn) so edge normals are clean
  const simplified: [number, number][] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const prev = rawPts[(i - 1 + rawPts.length) % rawPts.length];
    const cur = rawPts[i];
    const next = rawPts[(i + 1) % rawPts.length];
    const v1x = cur[0] - prev[0];
    const v1y = cur[1] - prev[1];
    const v2x = next[0] - cur[0];
    const v2y = next[1] - cur[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 0.3 || l2 < 0.3) continue;
    const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    if (Math.acos(cosA) / DEG >= 8) {
      simplified.push(cur);
    }
  }
  const pts = simplified.length >= 3 ? [...simplified] : [...rawPts];

  // Ensure counter-clockwise winding so left normal (-dy, dx) always points strictly inward
  const signedArea = (poly: [number, number][]) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      a += x1 * y2 - x2 * y1;
    }
    return a / 2;
  };
  if (signedArea(pts) < 0) pts.reverse();

  // Offset every edge inward by exact setbackM meters and intersect consecutive offset lines
  const n = pts.length;
  const shiftedLines: Array<{ p: [number, number]; d: [number, number] }> = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.1) continue;
    const nx = -dy / len;
    const ny = dx / len;
    shiftedLines.push({
      p: [a[0] + nx * setbackM, a[1] + ny * setbackM],
      d: [dx / len, dy / len],
    });
  }

  if (shiftedLines.length < 3) {
    return { type: 'FeatureCollection', features: [] };
  }

  const insetPts: [number, number][] = [];
  const m = shiftedLines.length;
  for (let i = 0; i < m; i++) {
    const l1 = shiftedLines[(i - 1 + m) % m];
    const l2 = shiftedLines[i];
    const cross = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0];
    if (Math.abs(cross) < 1e-4) {
      insetPts.push(l2.p);
      continue;
    }
    const rx = l2.p[0] - l1.p[0];
    const ry = l2.p[1] - l1.p[1];
    const t = (rx * l2.d[1] - ry * l2.d[0]) / cross;
    insetPts.push([l1.p[0] + t * l1.d[0], l1.p[1] + t * l1.d[1]]);
  }

  // Guard against inverted polygon on ultra-narrow plots
  if (signedArea(insetPts) <= 10) {
    return { type: 'FeatureCollection', features: [] };
  }

  const geoRing = insetPts.map((xy) => fromLocalMeters(xy, origin));
  geoRing.push(geoRing[0]);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [geoRing] },
      },
    ],
  };
}

/**
 * Builds a clean geodesic circle polygon of given radius (in meters)
 * to highlight the 300m neighborhood radius on the map.
 */
export function buildRadiusCircleGeoJSON(
  center: [number, number],
  radiusM: number,
  steps = 64
): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: { radiusM: number };
    geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  }>;
} {
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ring.push(fromLocalMeters([Math.cos(a) * radiusM, Math.sin(a) * radiusM], center));
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { radiusM },
        geometry: { type: 'Polygon', coordinates: [ring] },
      },
    ],
  };
}
