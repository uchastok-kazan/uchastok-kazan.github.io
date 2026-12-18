import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-worker.mjs`);
import { Compass, Grid2x2, Layers, Map as MapIcon, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  ALL_PLOTS,
  LOCATIONS,
  SITE_CONFIG,
  formatShortPrice,
  type LocationItem,
  type PlotItem,
} from '../data/catalog';
import { INFRASTRUCTURE_POIS, type PoiKind } from '../data/pois';

const POI_SVG: Record<PoiKind, string> = {
  shop: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  edu: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
  mosque: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-3 3-6 5-6 9v8h12v-8c0-4-3-6-6-9z"/></svg>',
  med: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  bus: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="14" rx="2"/><path d="M4 11h16"/><circle cx="8" cy="18" r="1.5"/><circle cx="16" cy="18" r="1.5"/></svg>',
};

interface KazanMapProps {
  selectedLocation: LocationItem | null;
  selectedPlot: PlotItem | null;
  hoveredLocationId: string | null;
  onSelectLocation: (loc: LocationItem) => void;
  onSelectPlot: (plot: PlotItem) => void;
  onResetOverview: () => void;
}

function buildMapStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      scheme: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri, OpenStreetMap',
      },
      satellite: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri World Imagery',
      },
      satLabels: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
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
        id: 'sat-labels-layer',
        type: 'raster',
        source: 'satLabels',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.9 },
      },
    ],
  };
}

function getAllLocationsBounds(): maplibregl.LngLatBounds {
  const bounds = new maplibregl.LngLatBounds();
  LOCATIONS.forEach((loc) => bounds.extend(loc.coords));
  return bounds;
}

export function KazanMap({
  selectedLocation,
  selectedPlot,
  hoveredLocationId,
  onSelectLocation,
  onSelectPlot,
  onResetOverview,
}: KazanMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const locationMarkersRef = useRef<
    Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>
  >(new Map());
  const plotMarkersRef = useRef<maplibregl.Marker[]>([]);
  const poiMarkersRef = useRef<Array<{ marker: maplibregl.Marker; el: HTMLDivElement }>>([]);

  const [layerMode, setLayerMode] = useState<'scheme' | 'satellite'>('scheme');
  const [showCadastre, setShowCadastre] = useState(true);
  const [is3D, setIs3D] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(),
      center: SITE_CONFIG.overviewCenter,
      zoom: 9.2,
      pitch: 14,
      bearing: 0,
      maxZoom: 18.2,
      minZoom: 8.2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    map.on('load', () => {
      // Neighboring cadastral parcels from NSPD (appear smoothly when zooming in)
      map.addSource('cadastral-context', {
        type: 'geojson',
        data: `${import.meta.env.BASE_URL}cadastral-context.geojson?v=2`,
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
        data: `${import.meta.env.BASE_URL}routes.geojson?v=9`,
      });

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
        data: `${import.meta.env.BASE_URL}cadastral-buildings.geojson?v=2`,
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

      // Mount nearby infrastructure POIs (shown automatically at zoom >= 11.8)
      const syncPoiVisibility = () => {
        const show = map.getZoom() >= 11.8;
        poiMarkersRef.current.forEach(({ el }) => {
          el.style.display = show ? 'inline-flex' : 'none';
        });
      };

      INFRASTRUCTURE_POIS.forEach((poi) => {
        const el = document.createElement('div');
        el.className = `vu-poi vu-poi--${poi.kind}`;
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

      map.on('zoom', syncPoiVisibility);
      syncPoiVisibility();

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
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
    map.setLayoutProperty('sat-labels-layer', 'visibility', isSat ? 'visible' : 'none');

    // Crisp slate lines & filled buildings on light scheme; bright white lines & subtle building outlines on satellite
    map.setPaintProperty('cadastre-neighbor-line', 'line-color', isSat ? '#FFFFFF' : '#16425B');
    map.setPaintProperty('cadastre-neighbor-fill', 'fill-color', isSat ? '#FFFFFF' : '#16425B');
    map.setPaintProperty('buildings-fill', 'fill-color', isSat ? '#E6F1F8' : '#7A96AA');
    map.setPaintProperty('buildings-fill', 'fill-opacity', isSat ? 0.16 : 0.68);
    map.setPaintProperty('buildings-line', 'line-color', isSat ? '#E8F4FA' : '#16425B');
    map.setPaintProperty('buildings-line', 'line-opacity', isSat ? 0.65 : 0.85);
  }, [layerMode, mapReady]);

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

    LOCATIONS.forEach((loc) => {
      const minPrice = Math.min(...loc.plots.map((p) => p.price));
      const priceText =
        loc.plots.length > 1
          ? `от ${formatShortPrice(minPrice)}`
          : formatShortPrice(minPrice);

      const isLesnoe = loc.id === 'lesnoe-ozero';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `vu-marker ${isLesnoe ? 'vu-marker--below' : ''}`;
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
  }, [mapReady, onSelectLocation]);

  // Update Location Marker highlight states
  useEffect(() => {
    locationMarkersRef.current.forEach(({ el }, id) => {
      const isSelected = selectedLocation?.id === id;
      const isHovered = hoveredLocationId === id;
      el.classList.toggle('is-active', isSelected);
      el.classList.toggle('is-hovered', isHovered);
      const hideForPlots =
        selectedLocation?.id === id && selectedLocation.plots.length > 1;
      el.style.display = hideForPlots ? 'none' : 'inline-flex';
    });
  }, [selectedLocation, hoveredLocationId]);

  // Render Plot-level markers & real GeoJSON polygons when inside a location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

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

    ALL_PLOTS.forEach((plot) => {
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
  }, [selectedLocation, selectedPlot, mapReady, onSelectPlot]);

  // Smooth authored camera flyTo when location / plot changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const cameraAction = reducedMotion ? 'jumpTo' : 'flyTo';
    const isNarrow = window.innerWidth < 960;

    if (selectedPlot) {
      setLayerMode('satellite');
      map[cameraAction]({
        center: selectedPlot.coords,
        zoom: selectedPlot.polygon ? 17.5 : 16.2,
        pitch: is3D ? 42 : 0,
        bearing: selectedLocation?.bearing ?? 0,
        padding: isNarrow ? { top: 64, bottom: 420, left: 20, right: 20 } : { top: 40, bottom: 70, left: 40, right: 40 },
        duration: 1100,
        essential: true,
      });
      return;
    }

    if (selectedLocation) {
      setLayerMode('satellite');
      map[cameraAction]({
        center: selectedLocation.coords,
        zoom: selectedLocation.zoom,
        pitch: is3D ? selectedLocation.pitch : 0,
        bearing: selectedLocation.bearing,
        padding: isNarrow ? { top: 64, bottom: 420, left: 20, right: 20 } : { top: 40, bottom: 70, left: 40, right: 40 },
        duration: 1200,
        essential: true,
      });
      return;
    }

    setLayerMode('scheme');
    map.fitBounds(getAllLocationsBounds(), {
      padding: isNarrow
        ? { top: 76, bottom: 96, left: 68, right: 92 }
        : { top: 96, bottom: 108, left: 100, right: 120 },
      pitch: is3D ? 14 : 0,
      bearing: 0,
      duration: reducedMotion ? 0 : 950,
      maxZoom: isNarrow ? 9.4 : 10.2,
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

  return (
    <div className="map-stage">
      <div
        ref={containerRef}
        className="map-container"
        aria-label="Интерактивная карта участков Казани"
      />

      {/* Top HUD */}
      <div className="map-hud-top">
        <div className="map-hud-group">
          {selectedLocation ? (
            <button type="button" className="hud-pill" onClick={onResetOverview}>
              <RotateCcw size={15} strokeWidth={2} />
              <span>Обзор Казани</span>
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
              onClick={() => setLayerMode('scheme')}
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

      {/* Custom Zoom Buttons */}
      <div className="map-zoom-stack" aria-label="Масштаб карты">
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

      {/* Bottom Floating Location Switcher */}
      <div className="map-bottom-bar" role="navigation" aria-label="Быстрый выбор локации">
        {LOCATIONS.map((loc) => {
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
        })}
      </div>
    </div>
  );
}
