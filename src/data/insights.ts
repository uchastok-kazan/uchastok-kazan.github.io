import rawInsights from '../../public/plot-insights.json';
import type { PoiKind } from './pois';

export type StoryTabId = 'overview' | 'buildable' | 'neighborhood' | 'schools' | 'terrain' | 'nature';

export interface StoryTabMeta {
  id: StoryTabId;
  shortLabel: string;
  title: string;
}

export const STORY_TABS: StoryTabMeta[] = [
  { id: 'overview', shortLabel: 'Обзор', title: 'Главное об участке' },
  { id: 'buildable', shortLabel: 'Пятно дома', title: 'Где встанет дом (вид сверху)' },
  { id: 'neighborhood', shortLabel: 'Застройка', title: 'Соседи и построенные дома' },
  { id: 'schools', shortLabel: 'Инфраструктура', title: 'Ближайшая инфраструктура' },
  { id: 'terrain', shortLabel: 'Рельеф 3D', title: 'Рельеф местности' },
  { id: 'nature', shortLabel: 'Природа', title: 'Озёра, реки, лес и солнце' },
];

export interface PlotInfraItem {
  id: string;
  label: string;
  kind: PoiKind;
  coords: [number, number];
  distM: number;
  distLabel: string;
  driveMin: number;
  walkMin: number | null;
}

export interface PlotNatureSpot {
  id: string;
  label: string;
  kind: 'water' | 'forest';
  coords: [number, number];
  distLabel: string;
}

export interface PlotInsight {
  dimensions: {
    frontM: number;
    depthM: number;
    label: string;
    buildableAreaSqm: number;
    summary: string;
  };
  overviewNote: string;
  neighborhood: {
    houses150m: number;
    houses300m: number;
    houses800m: number;
    parcels500m: number;
    summary: string;
  };
  terrain: {
    slopeLabel: string;
    drainageLabel: string;
    foundationLabel: string;
    summary: string;
  };
  infrastructure: {
    summary: string;
    items: PlotInfraItem[];
  };
  nature: {
    tags: string[];
    keyPoints: Array<{ label: string; time: string }>;
    spots: PlotNatureSpot[];
    summary: string;
  };
}

interface InsightsBundle {
  plots: Record<string, PlotInsight>;
}

const INSIGHTS_DATA = rawInsights as unknown as InsightsBundle;

export function getPlotInsight(plotId?: string | null): PlotInsight | null {
  if (!plotId) return null;
  return INSIGHTS_DATA.plots[plotId] ?? null;
}
