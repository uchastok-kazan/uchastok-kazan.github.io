import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-worker.mjs`);
import {
  Compass,
  Grid2x2,
  Home,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Navigation,
  Orbit,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  LOCATIONS,
  SITE_CONFIG,
  formatShortPrice,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { INFRASTRUCTURE_POIS, type PoiKind } from '../data/pois';
import { type PortfolioLocation, type PortfolioStage } from '../data/portfolio';
import { getPlotInsight, type StoryTabId } from '../data/insights';
import { trackEvent } from '../utils/analytics';
import {
  buildSunOverlayGeoJSON,
  fetchDriveRoute,
  formatHour,
  getSunPositionKazan,
  type UserDriveRoute,
} from '../utils/sunPath';
import {
  HOUSE_PRESETS,
  buildBuildableZoneGeoJSON,
  buildHouseFootprintGeoJSON,
  buildRadiusCircleGeoJSON,
  getPlotPrincipalAngle,
  getPolygonEdgeDimensions,
  type HousePreset,
} from '../utils/plotGeometry';

const POI_SVG: Record<PoiKind, string> = {
  shop: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  edu: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
  mosque: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-3 3-6 5-6 9v8h12v-8c0-4-3-6-6-9z"/></svg>',
  med: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  bus: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="14" rx="2"/><path d="M4 11h16"/><circle cx="8" cy="18" r="1.5"/><circle cx="16" cy="18" r="1.5"/></svg>',
};

interface KazanMapProps {
  locations?: LocationItem[];
  siteConfig?: SiteConfig;
  selectedLocation: LocationItem | null;
  selectedPlot: PlotItem | null;
  hoveredLocationId: string | null;
  onSelectLocation: (loc: LocationItem) => void;
  onSelectPlot: (plot: PlotItem) => void;
  onResetOverview: () => void;
  onOpenQuiz?: () => void;
  onNotify?: (message: string) => void;
  storyTab?: StoryTabId | null;
  focusedPoiId?: string | null;
  storyHousePresetId?: HousePreset['id'];
  storyHouseAngle?: number;
  sunTrigger?: number;
  portfolioMode?: 'active' | PortfolioStage;
  onChangePortfolioMode?: (mode: 'active' | PortfolioStage) => void;
  portfolioLocations?: PortfolioLocation[];
  selectedPortfolio?: PortfolioLocation | null;
  onSelectPortfolio?: (item: PortfolioLocation) => void;
}

function buildMapStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      scheme: {
        type: 'raster',
        tiles: [
          'https://mt0.google.com/vt/lyrs=m&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=m&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=m&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=m&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Google',
      },
      satellite: {
        type: 'raster',
        tiles: [
          'https://mt0.google.com/vt/lyrs=y&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=y&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=y&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=y&hl=ru&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff&x={x}&y={y}&z={z}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Google',
      },
      'aws-terrarium': {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 14,
      },
    },
    layers: [
      {
        id: 'scheme-layer',
        type: 'raster',
        source: 'scheme',
        layout: { visibility: 'visible' },
      },
      {
        id: 'satellite-layer',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: 'none' },
      },
      {
        id: 'terrain-hillshade',
        type: 'hillshade',
        source: 'aws-terrarium',
        layout: { visibility: 'none' },
        paint: {
          'hillshade-exaggeration': 0.55,
          'hillshade-shadow-color': '#0F172A',
          'hillshade-highlight-color': '#FFFBEB',
          'hillshade-accent-color': '#1E293B',
        },
      },
    ],
  };
}

function getAllLocationsBounds(locs: LocationItem[]): maplibregl.LngLatBounds {
  const bounds = new maplibregl.LngLatBounds();
  locs.forEach((loc) => bounds.extend(loc.coords));
  return bounds;
}

export function KazanMap({
  locations = LOCATIONS,
  siteConfig = SITE_CONFIG,
  selectedLocation,
  selectedPlot,
  hoveredLocationId,
  onSelectLocation,
  onSelectPlot,
  onResetOverview,
  onOpenQuiz,
  onNotify,
  storyTab = null,
  focusedPoiId = null,
  storyHousePresetId,
  storyHouseAngle,
  sunTrigger = 0,
  portfolioMode = 'active',
  onChangePortfolioMode,
  portfolioLocations = [],
  selectedPortfolio = null,
  onSelectPortfolio,
}: KazanMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const locationMarkersRef = useRef<
    Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>
  >(new Map());
  const plotMarkersRef = useRef<maplibregl.Marker[]>([]);
  const poiMarkersRef = useRef<Array<{ marker: maplibregl.Marker; el: HTMLDivElement }>>([]);
  const routeBoundsRef = useRef<Map<string, maplibregl.LngLatBounds>>(new Map());
  const cadastreLoadedRef = useRef(false);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userCoordsRef = useRef<[number, number] | null>(null);
  const geoWatchIdRef = useRef<number | null>(null);
  const orbitRafRef = useRef<number | null>(null);
  const routeAnimRafRef = useRef<number | null>(null);
  const sunMarkersRef = useRef<maplibregl.Marker[]>([]);
  const natureMarkersRef = useRef<Array<{ marker: maplibregl.Marker; el: HTMLDivElement }>>([]);
  const edgeMarkersRef = useRef<Array<{ marker: maplibregl.Marker; el: HTMLDivElement }>>([]);
  const portfolioMarkersRef = useRef<Array<{ marker: maplibregl.Marker; el: HTMLButtonElement; id: string }>>([]);
  const storyTabRef = useRef<StoryTabId | null>(storyTab);
  storyTabRef.current = storyTab;

  const [layerMode, setLayerMode] = useState<'scheme' | 'satellite'>('scheme');
  const [showCadastre, setShowCadastre] = useState(true);
  const [is3D, setIs3D] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hasUserLocation, setHasUserLocation] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [sunActive, setSunActive] = useState(false);
  const [sunHour, setSunHour] = useState(13);
  const [routeLoading, setRouteLoading] = useState(false);
  const [userRoute, setUserRoute] = useState<UserDriveRoute | null>(null);
  const [houseActive, setHouseActive] = useState(false);
  const [housePanelOpen, setHousePanelOpen] = useState(false);
  const [housePresetId, setHousePresetId] = useState<HousePreset['id']>('8x10');
  const [houseAngle, setHouseAngle] = useState(0);

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(),
      center: siteConfig.overviewCenter,
      zoom: 9.2,
      pitch: 14,
      bearing: 0,
      maxZoom: 18.2,
      minZoom: 8.2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    map.on('load', () => {
      const emptyFc = { type: 'FeatureCollection' as const, features: [] };

      // Neighboring cadastral parcels from NSPD (lazy-loaded on zoom / location select to keep startup fast)
      map.addSource('cadastral-context', {
        type: 'geojson',
        data: emptyFc,
      });

      map.addLayer({
        id: 'cadastre-neighbor-fill',
        type: 'fill',
        source: 'cadastral-context',
        minzoom: 13.5,
        paint: {
          'fill-color': '#FFFFFF',
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.8, 0,
            15.0, 0.06,
            17.0, 0.08,
          ],
        },
      });

      map.addLayer({
        id: 'cadastre-neighbor-line',
        type: 'line',
        source: 'cadastral-context',
        minzoom: 13.5,
        paint: {
          'line-color': '#FFFFFF',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.8, 0.8,
            16.5, 1.35,
          ],
          'line-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.6, 0,
            14.5, 0.52,
            16.2, 0.72,
          ],
        },
      });

      map.addSource('access-routes', {
        type: 'geojson',
        data: emptyFc,
      });

      // Fetch routes.geojson ONCE and populate both the map source and cached location bounds
      fetch(`${import.meta.env.BASE_URL}routes.geojson?v=9`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (!fc?.features) return;
          (map.getSource('access-routes') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
          const mapBounds = new Map<string, maplibregl.LngLatBounds>();
          for (const feat of fc.features) {
            const locId = feat?.properties?.locationId;
            const coords = feat?.geometry?.coordinates;
            if (!locId || !Array.isArray(coords)) continue;
            let b = mapBounds.get(locId);
            if (!b) {
              b = new maplibregl.LngLatBounds();
              mapBounds.set(locId, b);
            }
            for (const pt of coords) {
              if (Array.isArray(pt) && pt.length >= 2) {
                b.extend([pt[0], pt[1]]);
              }
            }
          }
          routeBoundsRef.current = mapBounds;
        })
        .catch(() => {});

      map.addLayer({
        id: 'routes-casing',
        type: 'line',
        source: 'access-routes',
        filter: ['==', ['get', 'locationId'], '__none__'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 6.8,
          'line-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'routes-primary',
        type: 'line',
        source: 'access-routes',
        filter: ['==', ['get', 'locationId'], '__none__'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#0EA5E9',
          'line-width': 3.8,
          'line-opacity': 0.96,
        },
      });

      map.addLayer({
        id: 'routes-alt',
        type: 'line',
        source: 'access-routes',
        filter: ['==', ['get', 'locationId'], '__none__'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#F97316',
          'line-width': 3.4,
          'line-dasharray': [2.5, 1.8],
          'line-opacity': 0.96,
        },
      });

      map.addSource('cadastral-buildings', {
        type: 'geojson',
        data: emptyFc,
      });

      const loadHeavyCadastre = () => {
        if (cadastreLoadedRef.current) return;
        cadastreLoadedRef.current = true;
        fetch(`${import.meta.env.BASE_URL}cadastral-buildings.geojson?v=3`)
          .then((r) => (r.ok ? r.json() : null))
          .then((fc) => {
            if (fc) {
              (map.getSource('cadastral-buildings') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
            }
          })
          .catch(() => {});
        fetch(`${import.meta.env.BASE_URL}cadastral-context.geojson?v=2`)
          .then((r) => (r.ok ? r.json() : null))
          .then((fc) => {
            if (fc) {
              (map.getSource('cadastral-context') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
            }
          })
          .catch(() => {});
      };

      map.on('zoomend', () => {
        if (map.getZoom() >= 12.2) {
          loadHeavyCadastre();
        }
      });

      map.addLayer({
        id: 'buildings-fill',
        type: 'fill',
        source: 'cadastral-buildings',
        minzoom: 13.2,
        paint: {
          'fill-color': '#7A96AA',
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.4, 0,
            14.4, 0.58,
            16.0, 0.72,
          ],
        },
      });

      map.addLayer({
        id: 'buildings-line',
        type: 'line',
        source: 'cadastral-buildings',
        minzoom: 13.2,
        paint: {
          'line-color': '#16425B',
          'line-width': 1.2,
          'line-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.4, 0,
            14.4, 0.75,
          ],
        },
      });

      // Subtle wide diagonal hatch pattern (4-5 light lines per plot so satellite stays clearly visible)
      const hatchSize = 48;
      const hatchCanvas = document.createElement('canvas');
      hatchCanvas.width = hatchSize;
      hatchCanvas.height = hatchSize;
      const hctx = hatchCanvas.getContext('2d');
      if (hctx) {
        hctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
        hctx.fillRect(0, 0, hatchSize, hatchSize);
        hctx.strokeStyle = 'rgba(255, 251, 225, 0.62)';
        hctx.lineWidth = 1.6;
        hctx.beginPath();
        hctx.moveTo(-6, hatchSize + 6);
        hctx.lineTo(hatchSize + 6, -6);
        hctx.moveTo(-6, 6);
        hctx.lineTo(6, -6);
        hctx.moveTo(hatchSize - 6, hatchSize + 6);
        hctx.lineTo(hatchSize + 6, hatchSize - 6);
        hctx.stroke();
        const imgData = hctx.getImageData(0, 0, hatchSize, hatchSize);
        if (!map.hasImage('selected-hatch')) {
          map.addImage('selected-hatch', {
            width: hatchSize,
            height: hatchSize,
            data: new Uint8Array(imgData.data.buffer),
          });
        }
      }

      map.addSource('plot-polygons', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      // Unselected plots (when another specific plot is active): calm neutral gray
      map.addLayer({
        id: 'plot-unselected-fill',
        type: 'fill',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'unselected'],
        paint: {
          'fill-color': '#94A3B8',
          'fill-opacity': 0.34,
        },
      });
      map.addLayer({
        id: 'plot-unselected-line',
        type: 'line',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'unselected'],
        paint: {
          'line-color': '#CBD5E1',
          'line-width': 2.0,
        },
      });

      // Location-level view (no specific plot chosen yet): warm amber
      map.addLayer({
        id: 'plot-main-fill',
        type: 'fill',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'main'],
        paint: {
          'fill-color': '#F59E0B',
          'fill-opacity': 0.36,
        },
      });
      map.addLayer({
        id: 'plot-main-line',
        type: 'line',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'main'],
        paint: {
          'line-color': '#FDE047',
          'line-width': 2.6,
        },
      });

      // Actively selected plot: bright fill + crisp diagonal hatching + bold border
      map.addLayer({
        id: 'plot-selected-fill',
        type: 'fill',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'selected'],
        paint: {
          'fill-pattern': 'selected-hatch',
          'fill-opacity': 0.96,
        },
      });
      map.addLayer({
        id: 'plot-selected-line',
        type: 'line',
        source: 'plot-polygons',
        filter: ['==', ['get', 'kind'], 'selected'],
        paint: {
          'line-color': '#FDE047',
          'line-width': 4.0,
        },
      });

      // Live "From Me to Plot" driving route layers
      map.addSource('user-drive-route', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'user-route-casing',
        type: 'line',
        source: 'user-drive-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 8.2,
          'line-opacity': 0.92,
        },
      });
      map.addLayer({
        id: 'user-route-line',
        type: 'line',
        source: 'user-drive-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#6366F1',
          'line-width': 4.6,
          'line-opacity': 0.98,
        },
      });

      // Interactive Solar Path overlay layers
      map.addSource('sun-arc', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'sun-arc-line',
        type: 'line',
        source: 'sun-arc',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FBBF24',
          'line-width': 3.2,
          'line-dasharray': [2.2, 2.0],
          'line-opacity': 0.95,
        },
      });
      map.addSource('sun-ray', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'sun-ray-glow',
        type: 'line',
        source: 'sun-ray',
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': '#FDE047',
          'line-width': 10,
          'line-opacity': 0.28,
        },
      });
      map.addLayer({
        id: 'sun-ray-line',
        type: 'line',
        source: 'sun-ray',
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': '#FEF08A',
          'line-width': 3,
          'line-opacity': 0.96,
        },
      });

      // Allowed buildable zone (~3m setback inside plot polygon, GZU-style)
      map.addSource('buildable-zone', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'buildable-zone-fill',
        type: 'fill',
        source: 'buildable-zone',
        paint: {
          'fill-color': '#10B981',
          'fill-opacity': 0.24,
        },
      });
      map.addLayer({
        id: 'buildable-zone-line',
        type: 'line',
        source: 'buildable-zone',
        paint: {
          'line-color': '#059669',
          'line-width': 2.2,
          'line-dasharray': [3, 2],
          'line-opacity': 0.95,
        },
      });

      // 300m neighborhood radius ring for Story "Застройка"
      map.addSource('story-radius', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'story-radius-fill',
        type: 'fill',
        source: 'story-radius',
        paint: {
          'fill-color': '#F59E0B',
          'fill-opacity': 0.08,
        },
      });
      map.addLayer({
        id: 'story-radius-line',
        type: 'line',
        source: 'story-radius',
        paint: {
          'line-color': '#D97706',
          'line-width': 2,
          'line-dasharray': [4, 3],
          'line-opacity': 0.85,
        },
      });

      // Real OSM forest & water polygons shown ONLY on "Природа" story tab (placed under plot polygons)
      map.addSource('nature-areas', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      fetch(`${import.meta.env.BASE_URL}nature-areas.geojson?v=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (fc) {
            (map.getSource('nature-areas') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
          }
        })
        .catch(() => {});

      map.addLayer(
        {
          id: 'nature-forest-fill',
          type: 'fill',
          source: 'nature-areas',
          layout: { visibility: 'none' },
          filter: ['all', ['==', ['get', 'kind'], 'forest'], ['==', ['get', 'locationId'], '__none__']],
          paint: {
            'fill-color': '#16A34A',
            'fill-opacity': 0.22,
          },
        },
        'plot-unselected-fill'
      );
      map.addLayer(
        {
          id: 'nature-forest-line',
          type: 'line',
          source: 'nature-areas',
          layout: { visibility: 'none' },
          filter: ['all', ['==', ['get', 'kind'], 'forest'], ['==', ['get', 'locationId'], '__none__']],
          paint: {
            'line-color': '#15803D',
            'line-width': 1.5,
            'line-opacity': 0.72,
          },
        },
        'plot-unselected-fill'
      );
      map.addLayer(
        {
          id: 'nature-water-fill',
          type: 'fill',
          source: 'nature-areas',
          layout: { visibility: 'none' },
          filter: ['all', ['==', ['get', 'kind'], 'water'], ['==', ['get', 'locationId'], '__none__']],
          paint: {
            'fill-color': '#0EA5E9',
            'fill-opacity': 0.34,
          },
        },
        'plot-unselected-fill'
      );
      map.addLayer(
        {
          id: 'nature-water-line',
          type: 'line',
          source: 'nature-areas',
          layout: { visibility: 'none' },
          filter: ['all', ['==', ['get', 'kind'], 'water'], ['==', ['get', 'locationId'], '__none__']],
          paint: {
            'line-color': '#0284C7',
            'line-width': 1.8,
            'line-opacity': 0.85,
          },
        },
        'plot-unselected-fill'
      );

      // Rare topographic contour lines (step 5m, index 10m) shown ONLY on "Рельеф 3D" tab
      map.addSource('terrain-contours', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      fetch(`${import.meta.env.BASE_URL}contours.geojson?v=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (fc) {
            (map.getSource('terrain-contours') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
          }
        })
        .catch(() => {});

      map.addLayer({
        id: 'terrain-contours-minor',
        type: 'line',
        source: 'terrain-contours',
        layout: { visibility: 'none' },
        filter: ['all', ['==', ['get', 'major'], false], ['==', ['get', 'locationId'], '__none__']],
        paint: {
          'line-color': [
            'match',
            ['get', 'band'],
            'high', '#FCD34D',
            'low', '#7DD3FC',
            '#FEF9C3',
          ],
          'line-width': 1.15,
          'line-dasharray': [4, 2],
          'line-opacity': 0.65,
        },
      });
      map.addLayer({
        id: 'terrain-contours-major',
        type: 'line',
        source: 'terrain-contours',
        layout: { visibility: 'none' },
        filter: ['all', ['==', ['get', 'major'], true], ['==', ['get', 'locationId'], '__none__']],
        paint: {
          'line-color': [
            'match',
            ['get', 'band'],
            'high', '#FBBF24',
            'low', '#38BDF8',
            '#FFFFFF',
          ],
          'line-width': 2.1,
          'line-opacity': 0.92,
        },
      });

      // Flat top-down architectural house footprint preview ("Примерить дом на участке")
      map.addSource('house-preview', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'house-fill',
        type: 'fill',
        source: 'house-preview',
        filter: ['in', ['get', 'part'], ['literal', ['house', 'terrace']]],
        paint: {
          'fill-color': [
            'match',
            ['get', 'part'],
            'terrace',
            '#F59E0B',
            '#F8FAFC',
          ],
          'fill-opacity': [
            'match',
            ['get', 'part'],
            'terrace',
            0.78,
            0.85,
          ],
        },
      });
      map.addLayer({
        id: 'house-outline',
        type: 'line',
        source: 'house-preview',
        filter: ['in', ['get', 'part'], ['literal', ['house', 'terrace']]],
        paint: {
          'line-color': '#0F172A',
          'line-width': 2.4,
          'line-opacity': 0.94,
        },
      });
      map.addLayer({
        id: 'house-ridge',
        type: 'line',
        source: 'house-preview',
        filter: ['==', ['get', 'part'], 'ridge'],
        paint: {
          'line-color': '#475569',
          'line-width': 1.5,
          'line-dasharray': [4, 3],
          'line-opacity': 0.85,
        },
      });

      // Mount nearby infrastructure POIs (shown automatically at zoom >= 11.8)
      // and plot side-length labels (shown automatically at zoom >= 15.6)
      const syncZoomVisibility = () => {
        const z = map.getZoom();
        const showPoi =
          storyTabRef.current === 'nature' ? false : z >= 11.8 || storyTabRef.current === 'schools';
        poiMarkersRef.current.forEach(({ el }) => {
          el.style.display = showPoi ? 'inline-flex' : 'none';
        });
        const showEdges = z >= 15.6;
        edgeMarkersRef.current.forEach(({ el }) => {
          el.style.display = showEdges ? 'inline-flex' : 'none';
        });
      };

      INFRASTRUCTURE_POIS.forEach((poi) => {
        const el = document.createElement('div');
        el.className = `vu-poi vu-poi--${poi.kind}`;
        el.dataset.poiId = poi.id;
        el.style.display = 'none';
        el.innerHTML = `
          <span class="vu-poi-dot" aria-hidden="true">${POI_SVG[poi.kind]}</span>
          <span class="vu-poi-label">${poi.label}</span>
        `;
        const marker = new maplibregl.Marker({ element: el, anchor: 'center', offset: [0, 0] })
          .setLngLat(poi.coords)
          .addTo(map);
        poiMarkersRef.current.push({ marker, el });
      });

      map.on('zoom', syncZoomVisibility);
      syncZoomVisibility();

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      if (orbitRafRef.current !== null) cancelAnimationFrame(orbitRafRef.current);
      if (routeAnimRafRef.current !== null) cancelAnimationFrame(routeAnimRafRef.current);
      if (geoWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
      sunMarkersRef.current.forEach((m) => m.remove());
      sunMarkersRef.current = [];
      natureMarkersRef.current.forEach(({ marker }) => marker.remove());
      natureMarkersRef.current = [];
      edgeMarkersRef.current.forEach(({ marker }) => marker.remove());
      edgeMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      locationMarkersRef.current.forEach(({ marker }) => marker.remove());
      locationMarkersRef.current.clear();
      plotMarkersRef.current.forEach((m) => m.remove());
      plotMarkersRef.current = [];
      poiMarkersRef.current.forEach(({ marker }) => marker.remove());
      poiMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync base layer visibility (Схема / Спутник) + neighbor cadastral color
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const isSat = layerMode === 'satellite';
    map.setLayoutProperty('scheme-layer', 'visibility', isSat ? 'none' : 'visible');
    map.setLayoutProperty('satellite-layer', 'visibility', isSat ? 'visible' : 'none');

    // Crisp slate lines & filled buildings on light scheme; bright white lines & subtle building outlines on satellite
    // In Story "Застройка" mode, highlight NSPD houses brightly in warm amber!
    const highlightHouses = storyTab === 'neighborhood';
    map.setPaintProperty('cadastre-neighbor-line', 'line-color', isSat ? '#FFFFFF' : '#16425B');
    map.setPaintProperty('cadastre-neighbor-fill', 'fill-color', isSat ? '#FFFFFF' : '#16425B');
    map.setPaintProperty(
      'buildings-fill',
      'fill-color',
      highlightHouses ? '#F59E0B' : isSat ? '#E6F1F8' : '#7A96AA'
    );
    map.setPaintProperty(
      'buildings-fill',
      'fill-opacity',
      highlightHouses ? 0.78 : isSat ? 0.16 : 0.68
    );
    map.setPaintProperty(
      'buildings-line',
      'line-color',
      highlightHouses ? '#92400E' : isSat ? '#E8F4FA' : '#16425B'
    );
    map.setPaintProperty(
      'buildings-line',
      'line-opacity',
      highlightHouses ? 0.96 : isSat ? 0.65 : 0.85
    );
  }, [layerMode, storyTab, mapReady]);

  // Sync cadastral neighbor grid + buildings visibility toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const vis = showCadastre ? 'visible' : 'none';
    map.setLayoutProperty('cadastre-neighbor-fill', 'visibility', vis);
    map.setLayoutProperty('cadastre-neighbor-line', 'visibility', vis);
    map.setLayoutProperty('buildings-fill', 'visibility', vis);
    map.setLayoutProperty('buildings-line', 'visibility', vis);
  }, [showCadastre, mapReady]);

  // Render Location Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    locationMarkersRef.current.forEach(({ marker }) => marker.remove());
    locationMarkersRef.current.clear();

    locations.forEach((loc) => {
      const minPrice = Math.min(...loc.plots.map((p) => p.price));
      const priceText =
        loc.plots.length > 1
          ? `от ${formatShortPrice(minPrice)}`
          : formatShortPrice(minPrice);

      const isLesnoe = loc.id === 'lesnoe-ozero';
      const isEast = loc.id === 'vysokaya-gora' || loc.id === 'obuhovo';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `vu-marker ${isLesnoe ? 'vu-marker--below' : ''} ${isEast ? 'vu-marker--east' : ''}`.trim();
      btn.setAttribute('aria-label', `${loc.name}, ${priceText}`);
      btn.innerHTML = `
        <span class="vu-marker-dot"></span>
        <span class="vu-marker-label">
          <span>${loc.shortName}</span>
          <span class="m-price tabular">${priceText}</span>
        </span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectLocation(loc);
      });

      // Strictly anchor the 24x24 dot center to the exact geographic coordinate
      const marker = new maplibregl.Marker({
        element: btn,
        anchor: 'center',
        offset: [0, 0],
      })
        .setLngLat(loc.coords)
        .addTo(map);

      locationMarkersRef.current.set(loc.id, { marker, el: btn });
    });
  }, [mapReady, locations, onSelectLocation]);

  // Update Location Marker highlight states
  useEffect(() => {
    locationMarkersRef.current.forEach(({ el }, id) => {
      const isSelected = selectedLocation?.id === id;
      const isHovered = hoveredLocationId === id;
      el.classList.toggle('is-active', isSelected);
      el.classList.toggle('is-hovered', isHovered);
      el.classList.toggle('is-dimmed', !selectedLocation && portfolioMode !== 'active');
      const hideForPlots =
        (selectedLocation?.id === id && selectedLocation.plots.length > 1) ||
        (!selectedLocation && portfolioMode !== 'active');
      el.style.display = hideForPlots ? 'none' : 'inline-flex';
    });
  }, [selectedLocation, hoveredLocationId, portfolioMode, mapReady]);

  // Render Upcoming / Completed Portfolio Location Markers on Map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    portfolioMarkersRef.current.forEach(({ marker }) => marker.remove());
    portfolioMarkersRef.current = [];

    if (selectedLocation || portfolioMode === 'active') return;

    const items = portfolioLocations.filter((item) => item.stage === portfolioMode);
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSel = selectedPortfolio?.id === item.id;
      const posClass =
        item.labelPos === 'left'
          ? 'vu-marker--left'
          : item.labelPos === 'top'
            ? 'vu-marker--top'
            : item.labelPos === 'bottom'
              ? 'vu-marker--below'
              : '';
      btn.className = `vu-marker vu-marker--portfolio is-${item.stage} ${posClass} ${isSel ? 'is-active' : ''}`.trim();
      btn.setAttribute('aria-label', `${item.name} (${item.stage === 'upcoming' ? 'В резерве · по запросу' : 'Реализовано'})`);
      const badge = item.stage === 'upcoming' ? 'По запросу' : '✓';
      btn.innerHTML = `
        <span class="vu-marker-dot"></span>
        <span class="vu-marker-label">
          <span>${item.shortName}</span>
          <span class="m-badge">${badge}</span>
        </span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectPortfolio?.(item);
      });

      const marker = new maplibregl.Marker({
        element: btn,
        anchor: 'center',
        offset: [0, 0],
      })
        .setLngLat(item.coords)
        .addTo(map);

      portfolioMarkersRef.current.push({ marker, el: btn, id: item.id });
    });

    if (selectedPortfolio) {
      const isNarrow = window.innerWidth < 960;
      map.flyTo({
        center: selectedPortfolio.coords,
        zoom: 12.2,
        pitch: 0,
        bearing: 0,
        padding: isNarrow
          ? { top: 64, bottom: Math.round(window.innerHeight * 0.44), left: 20, right: 20 }
          : { top: 60, bottom: 90, left: 40, right: 40 },
        duration: reducedMotion ? 0 : 750,
        essential: true,
      });
    } else if (items.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      items.forEach((it) => bounds.extend(it.coords));
      const isNarrow = window.innerWidth < 960;
      map.fitBounds(bounds, {
        padding: isNarrow
          ? { top: 108, bottom: 200, left: 26, right: 64 }
          : { top: 90, bottom: 135, left: 80, right: 130 },
        duration: reducedMotion ? 0 : 700,
        maxZoom: isNarrow ? 8.9 : 9.6,
      });
    }
  }, [mapReady, portfolioMode, portfolioLocations, selectedPortfolio, selectedLocation, onSelectPortfolio, reducedMotion]);

  // Render Plot-level markers & real GeoJSON polygons when inside a location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (selectedLocation && !cadastreLoadedRef.current) {
      cadastreLoadedRef.current = true;
      fetch(`${import.meta.env.BASE_URL}cadastral-buildings.geojson?v=3`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (fc) {
            (map.getSource('cadastral-buildings') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
          }
        })
        .catch(() => {});
      fetch(`${import.meta.env.BASE_URL}cadastral-context.geojson?v=2`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (fc) {
            (map.getSource('cadastral-context') as maplibregl.GeoJSONSource | undefined)?.setData(fc);
          }
        })
        .catch(() => {});
    }

    plotMarkersRef.current.forEach((m) => m.remove());
    plotMarkersRef.current = [];

    const features: Array<{
      type: 'Feature';
      properties: { kind: string; id: string };
      geometry: { type: 'Polygon'; coordinates: [number, number][][] };
    }> = [];

    // Highlight actively selected plot with bright hatching; non-selected plots stay calm gray
    const activePlotId =
      selectedPlot?.id ??
      (selectedLocation && selectedLocation.plots.length === 1
        ? selectedLocation.plots[0].id
        : null);

    const allPlots = locations.flatMap((l) => l.plots);
    allPlots.forEach((plot) => {
      if (plot.polygon) {
        let kind: 'selected' | 'unselected' | 'main' = 'main';
        if (activePlotId) {
          kind = plot.id === activePlotId ? 'selected' : 'unselected';
        } else if (selectedLocation) {
          kind = plot.locationId === selectedLocation.id ? 'main' : 'unselected';
        }
        features.push({
          type: 'Feature',
          properties: { kind, id: plot.id },
          geometry: { type: 'Polygon', coordinates: [plot.polygon] },
        });
      }
    });

    if (selectedLocation) {
      selectedLocation.plots.forEach((plot) => {
        if (selectedLocation.plots.length > 1) {
          const pin = document.createElement('button');
          pin.type = 'button';
          pin.className = `vu-plot-pin ${selectedPlot?.id === plot.id ? 'is-selected' : ''}`;
          pin.setAttribute('aria-label', `${plot.shortTitle}, ${formatShortPrice(plot.price)}`);
          pin.innerHTML = `
            <span class="vu-plot-dot"></span>
            <span class="vu-plot-label">${plot.shortTitle} · ${formatShortPrice(plot.price)}</span>
          `;
          pin.addEventListener('click', (e) => {
            e.stopPropagation();
            onSelectPlot(plot);
          });
          const marker = new maplibregl.Marker({ element: pin, anchor: 'center', offset: [0, 0] })
            .setLngLat(plot.coords)
            .addTo(map);
          plotMarkersRef.current.push(marker);
        }
      });
    }

    const src = map.getSource('plot-polygons') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({ type: 'FeatureCollection', features });
    }

    // Render exact side lengths in meters along the active plot boundary
    edgeMarkersRef.current.forEach(({ marker }) => marker.remove());
    edgeMarkersRef.current = [];
    const activePlot = activePlotId ? allPlots.find((p) => p.id === activePlotId) : null;
    if (activePlot?.polygon) {
      const dims = getPolygonEdgeDimensions(activePlot.polygon);
      const showNow = map.getZoom() >= 15.6;
      dims.forEach((dim) => {
        const el = document.createElement('div');
        el.className = 'vu-edge-dim tabular';
        el.textContent = dim.label;
        el.style.display = showNow ? 'inline-flex' : 'none';
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(dim.midpoint)
          .addTo(map);
        edgeMarkersRef.current.push({ marker, el });
      });
    }

    // Highlight access routes for selected location (or subtle all-routes overview)
    if (map.getLayer('routes-primary') && map.getLayer('routes-alt') && map.getLayer('routes-casing')) {
      if (selectedLocation) {
        const locId = selectedLocation.id;
        map.setFilter('routes-casing', ['==', ['get', 'locationId'], locId]);
        map.setFilter('routes-primary', ['all', ['==', ['get', 'locationId'], locId], ['==', ['get', 'variant'], 'primary']]);
        map.setFilter('routes-alt', ['all', ['==', ['get', 'locationId'], locId], ['==', ['get', 'variant'], 'alt']]);
        map.setPaintProperty('routes-casing', 'line-opacity', 0.92);
        map.setPaintProperty('routes-primary', 'line-opacity', 0.98);
        map.setPaintProperty('routes-alt', 'line-opacity', 0.98);
      } else {
        map.setFilter('routes-casing', ['==', ['get', 'locationId'], '__none__']);
        map.setFilter('routes-primary', ['==', ['get', 'locationId'], '__none__']);
        map.setFilter('routes-alt', ['==', ['get', 'locationId'], '__none__']);
      }
    }
  }, [selectedLocation, selectedPlot, locations, mapReady, onSelectPlot]);

  // Smooth authored camera flyTo when location / plot changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || storyTabRef.current) return;

    const cameraAction = reducedMotion ? 'jumpTo' : 'flyTo';
    const isNarrow = window.innerWidth < 960;
    const mobileBottomPad = Math.round(window.innerHeight * 0.46);

    if (selectedPlot) {
      map[cameraAction]({
        center: selectedPlot.coords,
        zoom: selectedPlot.polygon ? 17.3 : 16.2,
        pitch: is3D ? 42 : 0,
        bearing: selectedLocation?.bearing ?? 0,
        padding: isNarrow ? { top: 58, bottom: mobileBottomPad, left: 16, right: 16 } : { top: 40, bottom: 70, left: 40, right: 40 },
        duration: 1100,
        essential: true,
      });
      return;
    }

    if (selectedLocation) {
      map[cameraAction]({
        center: selectedLocation.coords,
        zoom: isNarrow ? Math.min(selectedLocation.zoom, 15.6) : selectedLocation.zoom,
        pitch: is3D ? selectedLocation.pitch : 0,
        bearing: selectedLocation.bearing,
        padding: isNarrow ? { top: 58, bottom: mobileBottomPad, left: 16, right: 16 } : { top: 40, bottom: 70, left: 40, right: 40 },
        duration: 1200,
        essential: true,
      });
      return;
    }

    setLayerMode('scheme');
    map.fitBounds(getAllLocationsBounds(locations), {
      padding: isNarrow
        ? { top: 72, bottom: 132, left: 48, right: 56 }
        : { top: 96, bottom: 132, left: 100, right: 120 },
      pitch: is3D ? 14 : 0,
      bearing: 0,
      duration: reducedMotion ? 0 : 950,
      maxZoom: isNarrow ? 9.3 : 10.1,
    });
  }, [selectedLocation, selectedPlot, mapReady, is3D, reducedMotion]);

  const handleToggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: next ? (selectedLocation ? 42 : 14) : 0,
      duration: reducedMotion ? 0 : 450,
    });
  };

  const handleShowRoute = () => {
    const map = mapRef.current;
    if (!map || !selectedLocation) return;
    trackEvent('click_route', { location: selectedLocation.id });
    setLayerMode('scheme');
    const isNarrow = window.innerWidth < 960;
    const container = map.getContainer();
    const cw = container.clientWidth || window.innerWidth;
    const ch = container.clientHeight || window.innerHeight;
    const padTop = isNarrow ? 62 : 76;
    const padBottom = isNarrow ? Math.round(ch * 0.52) : 96;
    const padSide = isNarrow ? 28 : 72;
    const bounds = routeBoundsRef.current.get(selectedLocation.id);

    if (bounds) {
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const centerLng = (sw.lng + ne.lng) / 2;
      const centerLat = (sw.lat + ne.lat) / 2;

      const availW = Math.max(120, cw - padSide * 2);
      const availH = Math.max(140, ch - padTop - padBottom);
      const lngFraction = Math.max(0.0001, (ne.lng - sw.lng) / 360);
      const latRad = (lat: number) => {
        const s = Math.sin((lat * Math.PI) / 180);
        return Math.log((1 + s) / (1 - s)) / 2;
      };
      const latFraction = Math.max(0.0001, (latRad(ne.lat) - latRad(sw.lat)) / Math.PI);
      const zoomW = Math.log2(availW / 512 / lngFraction);
      const zoomH = Math.log2(availH / 512 / latFraction);
      const targetZoom = Math.max(9.2, Math.min(13.8, Math.min(zoomW, zoomH) - 0.15));

      map.easeTo({
        center: [centerLng, centerLat],
        zoom: targetZoom,
        pitch: 0,
        bearing: 0,
        padding: { top: padTop, bottom: padBottom, left: padSide, right: padSide },
        duration: reducedMotion ? 0 : 850,
        essential: true,
      });
    } else {
      map.easeTo({
        center: selectedLocation.coords,
        zoom: 11.8,
        pitch: 0,
        bearing: 0,
        padding: { top: padTop, bottom: padBottom, left: padSide, right: padSide },
        duration: reducedMotion ? 0 : 750,
        essential: true,
      });
    }
  };

  const handleLocateMe = () => {
    const map = mapRef.current;
    if (!map) return;
    trackEvent('click_geolocation');
    if (!navigator.geolocation) {
      onNotify?.('Геолокация не поддерживается вашим браузером');
      return;
    }

    const placeUserDot = (lon: number, lat: number, fly: boolean) => {
      userCoordsRef.current = [lon, lat];
      if (!userMarkerRef.current) {
        const el = document.createElement('div');
        el.className = 'vu-user-loc';
        el.setAttribute('aria-label', 'Ваше местоположение');
        el.innerHTML = '<span class="vu-user-pulse"></span><span class="vu-user-dot"></span>';
        userMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([lon, lat])
          .addTo(map);
      } else {
        userMarkerRef.current.setLngLat([lon, lat]);
      }
      setHasUserLocation(true);

      if (fly) {
        const isNarrow = window.innerWidth < 960;
        map.flyTo({
          center: [lon, lat],
          zoom: Math.max(map.getZoom(), 13.2),
          pitch: 0,
          padding: isNarrow && selectedLocation
            ? { top: 58, bottom: Math.round(window.innerHeight * 0.46), left: 16, right: 16 }
            : { top: 40, bottom: 70, left: 40, right: 40 },
          duration: reducedMotion ? 0 : 900,
          essential: true,
        });
      }
    };

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        placeUserDot(pos.coords.longitude, pos.coords.latitude, true);
        if (geoWatchIdRef.current === null) {
          geoWatchIdRef.current = navigator.geolocation.watchPosition(
            (p) => placeUserDot(p.coords.longitude, p.coords.latitude, false),
            () => {},
            { enableHighAccuracy: false, maximumAge: 15000, timeout: 20000 }
          );
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          onNotify?.('Разрешите доступ к геолокации в браузере');
        } else {
          onNotify?.('Не удалось определить местоположение');
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  };

  // Reset interactive modes (360° orbit, Sun path, From-me route, 3D house) when leaving/switching plot
  useEffect(() => {
    setOrbiting(false);
    setSunActive(false);
    setUserRoute(null);
    setHouseActive(false);
    setHousePanelOpen(false);
    if (routeAnimRafRef.current !== null) {
      cancelAnimationFrame(routeAnimRafRef.current);
      routeAnimRafRef.current = null;
    }
    const map = mapRef.current;
    if (map && mapReady) {
      (map.getSource('user-drive-route') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [],
      });
      (map.getSource('house-preview') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [],
      });
    }
  }, [selectedLocation?.id, selectedPlot?.id, mapReady]);

  // Sync flat top-down House footprint + green buildable zone layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const hSrc = map.getSource('house-preview') as maplibregl.GeoJSONSource | undefined;
    const bSrc = map.getSource('buildable-zone') as maplibregl.GeoJSONSource | undefined;
    if (!hSrc || !bSrc) return;
    const showHouse = (houseActive || storyTab === 'buildable') && Boolean(selectedLocation);
    if (!showHouse || !selectedLocation) {
      hSrc.setData({ type: 'FeatureCollection', features: [] });
      bSrc.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    const targetPlot = selectedPlot ?? selectedLocation.plots[0];
    const center = targetPlot?.coords ?? selectedLocation.coords;
    const activePresetId = storyTab === 'buildable' && storyHousePresetId ? storyHousePresetId : housePresetId;
    const activeAngle =
      storyTab === 'buildable' && typeof storyHouseAngle === 'number'
        ? storyHouseAngle
        : houseAngle;
    const preset = HOUSE_PRESETS.find((p) => p.id === activePresetId) ?? HOUSE_PRESETS[1];
    hSrc.setData(buildHouseFootprintGeoJSON(center, preset.widthM, preset.lengthM, activeAngle));
    bSrc.setData(buildBuildableZoneGeoJSON(targetPlot?.polygon, 3.0));
  }, [
    houseActive,
    housePresetId,
    houseAngle,
    storyTab,
    storyHousePresetId,
    storyHouseAngle,
    selectedLocation,
    selectedPlot,
    mapReady,
  ]);

  // Sync Story Mode ("История участка") overlays, 3D terrain + contours, and camera choreography
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const emptyFC = { type: 'FeatureCollection' as const, features: [] };
    const radiusSrc = map.getSource('story-radius') as maplibregl.GeoJSONSource | undefined;

    const setContoursVisible = (visible: boolean, locId = '__none__') => {
      if (map.getLayer('terrain-contours-minor')) {
        map.setLayoutProperty('terrain-contours-minor', 'visibility', visible ? 'visible' : 'none');
        map.setFilter('terrain-contours-minor', ['all', ['==', ['get', 'major'], false], ['==', ['get', 'locationId'], locId]]);
      }
      if (map.getLayer('terrain-contours-major')) {
        map.setLayoutProperty('terrain-contours-major', 'visibility', visible ? 'visible' : 'none');
        map.setFilter('terrain-contours-major', ['all', ['==', ['get', 'major'], true], ['==', ['get', 'locationId'], locId]]);
      }
    };

    const setNatureAreasVisible = (visible: boolean, locId = '__none__') => {
      const vis = visible ? 'visible' : 'none';
      const forestFilter = ['all', ['==', ['get', 'kind'], 'forest'], ['==', ['get', 'locationId'], locId]] as maplibregl.FilterSpecification;
      const waterFilter = ['all', ['==', ['get', 'kind'], 'water'], ['==', ['get', 'locationId'], locId]] as maplibregl.FilterSpecification;
      if (map.getLayer('nature-forest-fill')) {
        map.setLayoutProperty('nature-forest-fill', 'visibility', vis);
        map.setFilter('nature-forest-fill', forestFilter);
      }
      if (map.getLayer('nature-forest-line')) {
        map.setLayoutProperty('nature-forest-line', 'visibility', vis);
        map.setFilter('nature-forest-line', forestFilter);
      }
      if (map.getLayer('nature-water-fill')) {
        map.setLayoutProperty('nature-water-fill', 'visibility', vis);
        map.setFilter('nature-water-fill', waterFilter);
      }
      if (map.getLayer('nature-water-line')) {
        map.setLayoutProperty('nature-water-line', 'visibility', vis);
        map.setFilter('nature-water-line', waterFilter);
      }
    };

    const clearNatureMarkers = () => {
      natureMarkersRef.current.forEach(({ marker }) => marker.remove());
      natureMarkersRef.current = [];
    };

    const setRoutesOpacity = (show: boolean) => {
      if (map.getLayer('routes-casing') && map.getLayer('routes-primary') && map.getLayer('routes-alt')) {
        map.setPaintProperty('routes-casing', 'line-opacity', show ? 0.92 : 0);
        map.setPaintProperty('routes-primary', 'line-opacity', show ? 0.98 : 0);
        map.setPaintProperty('routes-alt', 'line-opacity', show ? 0.98 : 0);
      }
    };

    if (!storyTab || !selectedPlot || !selectedLocation) {
      map.setTerrain(null);
      if (map.getLayer('terrain-hillshade')) {
        map.setLayoutProperty('terrain-hillshade', 'visibility', 'none');
      }
      setContoursVisible(false);
      setNatureAreasVisible(false);
      clearNatureMarkers();
      setRoutesOpacity(true);
      radiusSrc?.setData(emptyFC);
      return;
    }

    const insight = getPlotInsight(selectedPlot.id);
    const isNarrow = window.innerWidth < 960;
    const storyPad = isNarrow
      ? { top: 68, bottom: Math.round(window.innerHeight * 0.48), left: 18, right: 18 }
      : { top: 68, bottom: 72, left: 40, right: 40 };

    // 1. Real 3D DEM terrain + rare 5m contours ONLY on "Рельеф 3D" tab (natural exaggeration 1.2 so flat borders stay clean)
    if (storyTab === 'terrain') {
      map.setTerrain({ source: 'aws-terrarium', exaggeration: 1.2 });
      if (map.getLayer('terrain-hillshade')) {
        map.setLayoutProperty('terrain-hillshade', 'visibility', 'visible');
      }
      setContoursVisible(true, selectedLocation.id);
    } else {
      map.setTerrain(null);
      if (map.getLayer('terrain-hillshade')) {
        map.setLayoutProperty('terrain-hillshade', 'visibility', 'none');
      }
      setContoursVisible(false);
    }

    // 2. 300m neighborhood radius ring ONLY on "Застройка" tab
    if (storyTab === 'neighborhood') {
      radiusSrc?.setData(buildRadiusCircleGeoJSON(selectedPlot.coords, 300));
    } else {
      radiusSrc?.setData(emptyFC);
    }

    // 3. Show POIs ONLY on "Инфраструктура" (hide on "Природа" so lakes/rivers/forests take center stage!)
    poiMarkersRef.current.forEach(({ el }) => {
      const showPoi = storyTab === 'nature' ? false : map.getZoom() >= 11.8 || storyTab === 'schools';
      el.style.display = showPoi ? 'inline-flex' : 'none';
      el.classList.toggle('is-focused', storyTab === 'schools' && Boolean(focusedPoiId) && el.dataset.poiId === focusedPoiId);
    });

    // 3b. Nature markers + real forest/water polygons ONLY on "Природа" tab + hide driving routes there!
    clearNatureMarkers();
    setNatureAreasVisible(storyTab === 'nature', selectedLocation.id);
    setRoutesOpacity(storyTab !== 'nature');
    if (storyTab === 'nature' && insight?.nature?.spots?.length) {
      const WATER_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>';
      const TREE_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z"/><path d="M12 22v-3"/></svg>';
      insight.nature.spots.forEach((sp) => {
        const el = document.createElement('div');
        el.className = `vu-nature vu-nature--${sp.kind} ${focusedPoiId === sp.id ? 'is-focused' : ''}`;
        el.innerHTML = `
          <span class="vu-nature-dot" aria-hidden="true">${sp.kind === 'water' ? WATER_SVG : TREE_SVG}</span>
          <span class="vu-nature-label">${sp.label}</span>
        `;
        const marker = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-13, 0] })
          .setLngLat(sp.coords)
          .addTo(map);
        natureMarkersRef.current.push({ marker, el });
      });
    }

      const easeBoundsSafe = (
        b: maplibregl.LngLatBounds,
        maxZ: number,
        minZ = 10.2,
        dur = 800
      ) => {
        const sw = b.getSouthWest();
        const ne = b.getNorthEast();
        const container = map.getContainer();
        const cw = container.clientWidth || window.innerWidth;
        const ch = container.clientHeight || window.innerHeight;
        const padTop = isNarrow ? 64 : 76;
        const padBottom = isNarrow ? Math.round(ch * 0.5) : 96;
        const padSide = isNarrow ? 34 : 76;
        const availW = Math.max(120, cw - padSide * 2);
        const availH = Math.max(120, ch - padTop - padBottom);
        const lngFrac = Math.max(0.00025, (ne.lng - sw.lng) / 360);
        const latRad = (lat: number) => {
          const s = Math.sin((lat * Math.PI) / 180);
          return Math.log((1 + s) / (1 - s)) / 2;
        };
        const latFrac = Math.max(0.00025, (latRad(ne.lat) - latRad(sw.lat)) / Math.PI);
        const rawZ = Math.min(Math.log2(availW / 512 / lngFrac), Math.log2(availH / 512 / latFrac)) - 0.25;
        const z = Math.max(minZ, Math.min(maxZ, rawZ));
        map.easeTo({
          center: [(sw.lng + ne.lng) / 2, (sw.lat + ne.lat) / 2],
          zoom: z,
          pitch: 0,
          bearing: 0,
          padding: { top: padTop, bottom: padBottom, left: padSide, right: padSide },
          duration: reducedMotion ? 0 : dur,
          essential: true,
        });
      };

      // 4. Authored camera & basemap per story slide
    setOrbiting(false);
    if (storyTab !== 'nature') setSunActive(false);

    if (storyTab === 'overview') {
      setLayerMode('scheme');
      map.easeTo({
        center: selectedPlot.coords,
        zoom: selectedPlot.polygon ? 16.9 : 16.0,
        pitch: 28,
        bearing: selectedLocation.bearing,
        padding: storyPad,
        duration: reducedMotion ? 0 : 700,
      });
    } else if (storyTab === 'buildable') {
      setLayerMode('satellite');
      map.easeTo({
        center: selectedPlot.coords,
        zoom: 17.8,
        pitch: 0,
        bearing: 0,
        padding: storyPad,
        duration: reducedMotion ? 0 : 700,
      });
    } else if (storyTab === 'neighborhood') {
      setShowCadastre(true);
      setLayerMode('scheme');
      map.easeTo({
        center: selectedPlot.coords,
        zoom: isNarrow ? 15.1 : 15.6,
        pitch: 38,
        bearing: selectedLocation.bearing,
        padding: storyPad,
        duration: reducedMotion ? 0 : 800,
      });
    } else if (storyTab === 'schools' && insight) {
      setLayerMode('scheme');
      const targetPoi = focusedPoiId
        ? insight.infrastructure.items.find((i) => i.id === focusedPoiId)
        : null;
      const b = new maplibregl.LngLatBounds();
      b.extend(selectedPlot.coords);
      if (targetPoi) {
        b.extend(targetPoi.coords);
      } else {
        insight.infrastructure.items.slice(0, 6).forEach((i) => b.extend(i.coords));
      }
      easeBoundsSafe(b, targetPoi ? 14.6 : 13.8, 10.6, 800);
    } else if (storyTab === 'terrain') {
      setLayerMode('satellite');
      map.easeTo({
        center: selectedPlot.coords,
        zoom: isNarrow ? 14.6 : 15.1,
        pitch: 48,
        bearing: (selectedLocation.bearing + 35) % 360,
        padding: storyPad,
        duration: reducedMotion ? 0 : 900,
      });
    } else if (storyTab === 'nature' && insight) {
      setLayerMode('scheme');
      const spots = insight.nature.spots ?? [];
      const targetSpot = focusedPoiId ? spots.find((s) => s.id === focusedPoiId) : null;
      const b = new maplibregl.LngLatBounds();
      b.extend(selectedPlot.coords);
      if (targetSpot) {
        b.extend(targetSpot.coords);
      } else {
        spots.forEach((s) => b.extend(s.coords));
      }
      easeBoundsSafe(b, targetSpot ? 14.5 : 13.4, 10.5, 800);
    }
  }, [storyTab, focusedPoiId, selectedPlot, selectedLocation, mapReady, reducedMotion]);

  // Allow Story "Природа и путь" button to toggle Sun compass directly
  useEffect(() => {
    if (sunTrigger > 0 && selectedLocation) {
      handleToggleSun();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sunTrigger]);

  // 360° drone orbit animation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !orbiting || !selectedLocation) {
      if (orbitRafRef.current !== null) {
        cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
      return;
    }

    const targetCenter = selectedPlot?.coords ?? selectedLocation.coords;
    setLayerMode('satellite');
    const isNarrow = window.innerWidth < 960;
    map.easeTo({
      center: targetCenter,
      zoom: selectedPlot?.polygon ? 17.2 : 16.4,
      pitch: 58,
      padding: isNarrow
        ? { top: 58, bottom: Math.round(window.innerHeight * 0.46), left: 16, right: 16 }
        : { top: 40, bottom: 70, left: 40, right: 40 },
      duration: 600,
    });

    let lastTime = performance.now();
    const stopOnUserInput = () => setOrbiting(false);
    map.once('dragstart', stopOnUserInput);
    map.once('wheel', stopOnUserInput);
    map.once('touchstart', stopOnUserInput);

    const step = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      map.setBearing((map.getBearing() + dt * 18) % 360);
      orbitRafRef.current = requestAnimationFrame(step);
    };
    const startTimer = window.setTimeout(() => {
      lastTime = performance.now();
      orbitRafRef.current = requestAnimationFrame(step);
    }, 620);

    return () => {
      window.clearTimeout(startTimer);
      if (orbitRafRef.current !== null) {
        cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
      map.off('dragstart', stopOnUserInput);
      map.off('wheel', stopOnUserInput);
      map.off('touchstart', stopOnUserInput);
    };
  }, [orbiting, selectedLocation, selectedPlot, mapReady]);

  // Solar path overlay ("Ход солнца")
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const clearSun = () => {
      sunMarkersRef.current.forEach((m) => m.remove());
      sunMarkersRef.current = [];
      (map.getSource('sun-arc') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [],
      });
      (map.getSource('sun-ray') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [],
      });
    };

    if (!sunActive || !selectedLocation) {
      clearSun();
      return;
    }

    const center = selectedPlot?.coords ?? selectedLocation.coords;
    const radiusM = selectedPlot?.polygon ? 58 : 88;
    const overlay = buildSunOverlayGeoJSON(center, sunHour, radiusM);

    (map.getSource('sun-arc') as maplibregl.GeoJSONSource | undefined)?.setData(overlay.arc);
    (map.getSource('sun-ray') as maplibregl.GeoJSONSource | undefined)?.setData(overlay.ray);

    sunMarkersRef.current.forEach((m) => m.remove());
    sunMarkersRef.current = [];

    const makeLabelMarker = (coords: [number, number], text: string, cls: string) => {
      const el = document.createElement('div');
      el.className = cls;
      el.textContent = text;
      const m = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(coords).addTo(map);
      sunMarkersRef.current.push(m);
    };

    makeLabelMarker(overlay.sunrisePoint, 'Восход · СВ', 'vu-sun-tag');
    makeLabelMarker(overlay.noonPoint, 'Полдень · Юг', 'vu-sun-tag');
    makeLabelMarker(overlay.sunsetPoint, 'Закат · СЗ', 'vu-sun-tag');

    const sunEl = document.createElement('div');
    sunEl.className = 'vu-sun-orb';
    sunEl.setAttribute('aria-label', 'Положение солнца');
    sunEl.innerHTML = '☀';
    const sunMarker = new maplibregl.Marker({ element: sunEl, anchor: 'center' })
      .setLngLat(overlay.sunPoint)
      .addTo(map);
    sunMarkersRef.current.push(sunMarker);
  }, [sunActive, sunHour, selectedLocation, selectedPlot, mapReady]);

  const handleToggleSun = () => {
    if (!selectedLocation) return;
    const next = !sunActive;
    setOrbiting(false);
    setUserRoute(null);
    setSunActive(next);
    if (next) {
      trackEvent('click_sun_compass', { location: selectedLocation.id });
      setLayerMode('satellite');
      const map = mapRef.current;
      const center = selectedPlot?.coords ?? selectedLocation.coords;
      const isNarrow = window.innerWidth < 960;
      map?.easeTo({
        center,
        zoom: isNarrow ? (selectedPlot?.polygon ? 16.0 : 15.5) : (selectedPlot?.polygon ? 16.6 : 15.9),
        pitch: 0,
        bearing: 0,
        padding: isNarrow
          ? { top: 60, bottom: Math.round(window.innerHeight * 0.58), left: 22, right: 22 }
          : { top: 64, bottom: 118, left: 40, right: 40 },
        duration: reducedMotion ? 0 : 750,
      });
    }
  };

  const handleToggleOrbit = () => {
    if (!selectedLocation) return;
    setSunActive(false);
    setUserRoute(null);
    const next = !orbiting;
    if (next) trackEvent('click_orbit_360', { location: selectedLocation.id });
    setOrbiting(next);
  };

  const handleRouteFromMe = () => {
    const map = mapRef.current;
    if (!map || !selectedLocation) return;
    trackEvent('click_route_from_me', { location: selectedLocation.id });
    setOrbiting(false);
    setSunActive(false);

    const runWithCoords = async (from: [number, number], fromLabel = 'От вас') => {
      const dest = selectedPlot?.coords ?? selectedLocation.coords;
      setRouteLoading(true);
      const result = await fetchDriveRoute(from, dest);
      result.fromLabel = fromLabel;
      setRouteLoading(false);
      setUserRoute(result);
      setLayerMode('scheme');

      const bounds = new maplibregl.LngLatBounds();
      result.coords.forEach((pt) => bounds.extend(pt));
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const isNarrow = window.innerWidth < 960;
      const container = map.getContainer();
      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      const padTop = isNarrow ? 62 : 76;
      const padBottom = isNarrow ? Math.round(ch * 0.54) : 112;
      const padSide = isNarrow ? 28 : 72;
      const availW = Math.max(120, cw - padSide * 2);
      const availH = Math.max(140, ch - padTop - padBottom);
      const lngFrac = Math.max(0.0002, (ne.lng - sw.lng) / 360);
      const latRad = (lat: number) => {
        const s = Math.sin((lat * Math.PI) / 180);
        return Math.log((1 + s) / (1 - s)) / 2;
      };
      const latFrac = Math.max(0.0002, (latRad(ne.lat) - latRad(sw.lat)) / Math.PI);
      const z = Math.max(
        8.5,
        Math.min(
          14.5,
          Math.min(Math.log2(availW / 512 / lngFrac), Math.log2(availH / 512 / latFrac)) - 0.18
        )
      );

      map.easeTo({
        center: [(sw.lng + ne.lng) / 2, (sw.lat + ne.lat) / 2],
        zoom: z,
        pitch: 0,
        bearing: 0,
        padding: { top: padTop, bottom: padBottom, left: padSide, right: padSide },
        duration: reducedMotion ? 0 : 850,
      });

      const src = map.getSource('user-drive-route') as maplibregl.GeoJSONSource | undefined;
      if (!src) return;
      if (reducedMotion || result.coords.length <= 2) {
        src.setData({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: result.coords } }],
        });
        return;
      }
      const total = result.coords.length;
      const startTs = performance.now();
      const animMs = 950;
      const drawStep = (now: number) => {
        const t = Math.min(1, (now - startTs) / animMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const count = Math.max(2, Math.ceil(total * eased));
        src.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: result.coords.slice(0, count) },
            },
          ],
        });
        if (t < 1) {
          routeAnimRafRef.current = requestAnimationFrame(drawStep);
        }
      };
      routeAnimRafRef.current = requestAnimationFrame(drawStep);
    };

    if (userCoordsRef.current) {
      void runWithCoords(userCoordsRef.current, 'От вас');
      return;
    }

    const fallbackKazanCenter = () => {
      onNotify?.('Геолокация недоступна — маршрут от центра Казани');
      void runWithCoords([49.1088, 55.7963], 'От центра');
    };

    if (!navigator.geolocation) {
      fallbackKazanCenter();
      return;
    }

    setRouteLoading(true);
    let settled = false;
    const hardTimeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      fallbackKazanCenter();
    }, 4500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardTimeout);
        const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        userCoordsRef.current = coords;
        if (!userMarkerRef.current) {
          const el = document.createElement('div');
          el.className = 'vu-user-loc';
          el.setAttribute('aria-label', 'Ваше местоположение');
          el.innerHTML = '<span class="vu-user-pulse"></span><span class="vu-user-dot"></span>';
          userMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat(coords)
            .addTo(map);
        } else {
          userMarkerRef.current.setLngLat(coords);
        }
        setHasUserLocation(true);
        void runWithCoords(coords, 'От вас');
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardTimeout);
        fallbackKazanCenter();
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
    );
  };

  const clearUserRoute = () => {
    setUserRoute(null);
    const map = mapRef.current;
    (map?.getSource('user-drive-route') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: [],
    });
  };

  const handleToggleHouse = () => {
    if (!selectedLocation) return;
    setSunActive(false);
    setUserRoute(null);
    if (!houseActive) {
      const targetPlot = selectedPlot ?? selectedLocation.plots[0];
      const baseAngle = getPlotPrincipalAngle(targetPlot?.polygon);
      setHouseAngle(baseAngle);
      setHouseActive(true);
      setHousePanelOpen(true);
      trackEvent('click_house_preview', { plot: targetPlot?.id ?? selectedLocation.id });
      setLayerMode('satellite');
      const map = mapRef.current;
      const isNarrow = window.innerWidth < 960;
      map?.easeTo({
        center: targetPlot?.coords ?? selectedLocation.coords,
        zoom: 17.6,
        pitch: 0,
        padding: isNarrow
          ? { top: 60, bottom: Math.round(window.innerHeight * 0.56), left: 20, right: 20 }
          : { top: 60, bottom: 110, left: 40, right: 40 },
        duration: reducedMotion ? 0 : 750,
      });
    } else {
      setHousePanelOpen((v) => !v);
    }
  };

  const handleCloseHouse = (removeModel: boolean) => {
    setHousePanelOpen(false);
    if (removeModel) setHouseActive(false);
  };

  const sunMeta = sunActive
    ? getSunPositionKazan(sunHour, (selectedPlot?.coords ?? selectedLocation?.coords)?.[1] ?? 55.85)
    : null;

  return (
    <div
      className={`map-stage ${houseActive || storyTab === 'buildable' ? 'is-house-preview' : ''} ${sunActive ? 'is-sun-preview' : ''} ${storyTab ? 'is-story-mode' : ''}`.trim()}
    >
      <div
        ref={containerRef}
        className="map-container"
        aria-label="Интерактивная карта участков Казани"
      />

      {/* Top HUD */}
      <div className="map-hud-top">
        <div className={`map-hud-group ${!selectedLocation ? 'map-hud-group--overview' : ''}`}>
          {selectedLocation ? (
            <>
              <button type="button" className="hud-pill hud-back" onClick={onResetOverview} title="Обзор Казани">
                <RotateCcw size={14} strokeWidth={2} />
                <span>Обзор</span>
              </button>
              <button
                type="button"
                className="hud-pill hud-route"
                onClick={handleShowRoute}
                title="Показать маршрут проезда от развязок"
              >
                <Route size={14} strokeWidth={2.2} />
                <span>Проезд</span>
              </button>
            </>
          ) : onOpenQuiz ? (
            <button
              type="button"
              className="hud-pill hud-quiz"
              onClick={onOpenQuiz}
              title="Ответьте на 3 вопроса — подберём лучшие участки"
            >
              <Sparkles size={15} strokeWidth={2.2} />
              <span>Подобрать участок за 15 сек</span>
            </button>
          ) : (
            <div className="hud-pill hud-hint" style={{ cursor: 'default' }}>
              <MapIcon size={15} strokeWidth={2} />
              <span>Нажмите на точку локации</span>
            </div>
          )}
        </div>

        <div className="map-hud-group">
          <div className="hud-seg" role="group" aria-label="Слой карты">
            <button
              type="button"
              className={`hud-seg-btn ${layerMode === 'scheme' ? 'active' : ''}`}
              onClick={() => {
                setLayerMode('scheme');
                if (selectedLocation && mapRef.current && mapRef.current.getZoom() > 14.5) {
                  handleShowRoute();
                }
              }}
            >
              <MapIcon size={14} strokeWidth={2} />
              Схема
            </button>
            <button
              type="button"
              className={`hud-seg-btn ${layerMode === 'satellite' ? 'active' : ''}`}
              onClick={() => setLayerMode('satellite')}
            >
              <Layers size={14} strokeWidth={2} />
              Спутник
            </button>
          </div>

          <button
            type="button"
            className={`hud-pill hud-cadastre ${showCadastre ? 'active' : ''}`}
            onClick={() => setShowCadastre((v) => !v)}
            title="Показать границы соседних участков по кадастру"
          >
            <Grid2x2 size={15} strokeWidth={2} />
            <span>Границы</span>
          </button>

          <button
            type="button"
            className={`hud-pill hud-3d ${is3D ? 'active' : ''}`}
            onClick={handleToggle3D}
            title="Переключить 3D-наклон карты"
          >
            <Compass size={15} strokeWidth={2} />
            3D
          </button>
        </div>
      </div>

      {/* Custom Zoom + Geolocation Buttons */}
      <div className="map-zoom-stack" aria-label="Управление картой">
        <button
          type="button"
          className={`zoom-btn zoom-geo ${hasUserLocation ? 'active' : ''} ${locating ? 'is-loading' : ''}`}
          aria-label="Показать моё местоположение"
          title="Где я на карте"
          onClick={handleLocateMe}
        >
          <LocateFixed size={17} strokeWidth={2.1} />
        </button>
        <button
          type="button"
          className="zoom-btn"
          aria-label="Приблизить"
          onClick={() => mapRef.current?.zoomIn({ duration: reducedMotion ? 0 : 280 })}
        >
          <Plus size={18} strokeWidth={2} />
        </button>
        <button
          type="button"
          className="zoom-btn"
          aria-label="Отдалить"
          onClick={() => mapRef.current?.zoomOut({ duration: reducedMotion ? 0 : 280 })}
        >
          <Minus size={18} strokeWidth={2} />
        </button>
      </div>

      {/* Interactive 2026 Plot Tools Bar (From Me / 360° Orbit / Sun Path) */}
      {selectedLocation && (
        <div className="map-wow-dock">
          {userRoute ? (
            <div className="wow-card wow-route-card">
              <div className="wow-route-stats">
                <span className="wow-route-badge">{userRoute.fromLabel || 'От вас'}</span>
                <strong className="tabular">
                  {String(userRoute.distanceKm).replace('.', ',')} км · ~{userRoute.durationMin} мин
                </strong>
              </div>
              <div className="wow-route-actions">
                <a
                  href={`https://yandex.ru/maps/?rtext=${userRoute.from[1]},${userRoute.from[0]}~${userRoute.to[1]},${userRoute.to[0]}&rtt=auto`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wow-nav-link"
                >
                  <Navigation size={13} strokeWidth={2.2} />
                  Навигатор
                </a>
                <button
                  type="button"
                  className="wow-close-btn"
                  aria-label="Скрыть маршрут"
                  onClick={clearUserRoute}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          ) : sunActive && sunMeta ? (
            <div className="wow-card wow-sun-card">
              <div className="wow-sun-head">
                <span className="wow-sun-time tabular">
                  <Sun size={15} strokeWidth={2.2} />
                  {formatHour(sunHour)} — {sunMeta.label}
                </span>
                <button
                  type="button"
                  className="wow-close-btn"
                  aria-label="Закрыть ход солнца"
                  onClick={() => setSunActive(false)}
                >
                  <X size={15} />
                </button>
              </div>
              <input
                type="range"
                min={5}
                max={21}
                step={0.5}
                value={sunHour}
                aria-label="Время дня для солнца"
                className="wow-sun-slider"
                onChange={(e) => setSunHour(Number(e.target.value))}
              />
            </div>
          ) : housePanelOpen && houseActive ? (
            <div className="wow-card wow-house-card">
              <div className="wow-sun-head">
                <span className="wow-house-title">
                  <Home size={15} strokeWidth={2.2} />
                  Примерить дом (с террасой)
                </span>
                <div className="wow-route-actions">
                  <button
                    type="button"
                    className="wow-mini-btn"
                    title="Свернуть панель, оставить дом на карте"
                    onClick={() => handleCloseHouse(false)}
                  >
                    Готово
                  </button>
                  <button
                    type="button"
                    className="wow-close-btn"
                    aria-label="Убрать макет дома"
                    title="Убрать дом с карты"
                    onClick={() => handleCloseHouse(true)}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
              <div className="wow-house-controls">
                {HOUSE_PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    className={`wow-size-chip ${housePresetId === pr.id ? 'active' : ''}`}
                    onClick={() => setHousePresetId(pr.id)}
                  >
                    {pr.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="wow-size-chip"
                  title="Повернуть дом на 90°"
                  onClick={() => setHouseAngle((a) => (a + 90) % 360)}
                >
                  <RotateCw size={13} strokeWidth={2.2} />
                  90°
                </button>
              </div>
            </div>
          ) : (
            <div className="wow-pill-row" role="group" aria-label="Интерактивные эффекты участка">
              <button
                type="button"
                className={`wow-pill ${routeLoading ? 'is-loading' : ''}`}
                onClick={handleRouteFromMe}
                disabled={routeLoading}
                title="Рассчитать маршрут и время на авто от вашего местоположения"
              >
                <Navigation size={14} strokeWidth={2.2} />
                <span>{routeLoading ? 'Считаю...' : 'От меня'}</span>
              </button>

              <button
                type="button"
                className={`wow-pill ${orbiting ? 'active' : ''}`}
                onClick={handleToggleOrbit}
                title="Облететь участок по кругу на спутнике (эффект дрона)"
              >
                <Orbit size={14} strokeWidth={2.2} />
                <span>{orbiting ? 'Стоп' : '360°'}</span>
              </button>

              <button
                type="button"
                className={`wow-pill ${sunActive ? 'active' : ''}`}
                onClick={handleToggleSun}
                title="Показать ход солнца на участке в течение дня"
              >
                <Sun size={14} strokeWidth={2.2} />
                <span>Солнце</span>
              </button>

              <button
                type="button"
                className={`wow-pill ${houseActive ? 'active' : ''}`}
                onClick={handleToggleHouse}
                title="Примерить пятно дома в масштабе (вид сверху)"
              >
                <Home size={14} strokeWidth={2.2} />
                <span>Дом</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Portfolio Switch + Location Switcher */}
      <div className="map-bottom-dock">
        {!selectedLocation && onChangePortfolioMode && portfolioLocations.length > 0 && (
          <div className="map-portfolio-switch" role="tablist" aria-label="Статус локаций">
            <button
              type="button"
              role="tab"
              aria-selected={portfolioMode === 'active'}
              className={`map-port-btn ${portfolioMode === 'active' ? 'active' : ''}`}
              onClick={() => onChangePortfolioMode('active')}
            >
              В продаже · {locations.length}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portfolioMode === 'upcoming'}
              className={`map-port-btn is-upcoming ${portfolioMode === 'upcoming' ? 'active' : ''}`}
              onClick={() => onChangePortfolioMode('upcoming')}
            >
              Резерв · {portfolioLocations.filter((i) => i.stage === 'upcoming').length}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portfolioMode === 'completed'}
              className={`map-port-btn is-completed ${portfolioMode === 'completed' ? 'active' : ''}`}
              onClick={() => onChangePortfolioMode('completed')}
            >
              Реализовано · {portfolioLocations.filter((i) => i.stage === 'completed').length}
            </button>
          </div>
        )}

        <div className="map-bottom-bar" role="navigation" aria-label="Быстрый выбор локации">
          {portfolioMode === 'active' || selectedLocation ? (
            locations.map((loc) => {
              const minPrice = Math.min(...loc.plots.map((p) => p.price));
              const active = selectedLocation?.id === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  className={`loc-chip ${active ? 'active' : ''}`}
                  onClick={() => onSelectLocation(loc)}
                >
                  <span>{loc.shortName}</span>
                  <span className="loc-chip-price tabular">
                    {loc.plots.length > 1
                      ? `от ${formatShortPrice(minPrice)}`
                      : formatShortPrice(minPrice)}
                  </span>
                </button>
              );
            })
          ) : (
            portfolioLocations
              .filter((item) => item.stage === portfolioMode && item.showInBar !== false)
              .map((item) => {
                const active = selectedPortfolio?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`loc-chip loc-chip--${item.stage} ${active ? 'active' : ''}`}
                    onClick={() => onSelectPortfolio?.(item)}
                  >
                    <span>{item.shortName}</span>
                  </button>
                );
              })
          )}
        </div>
      </div>
    </div>
  );
}
