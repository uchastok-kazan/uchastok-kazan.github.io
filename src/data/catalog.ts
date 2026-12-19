import rawCatalog from '../../public/catalog-data.json';
import { IS_REALTOR_EDITION } from '../edition';

export type PlotStatus = 'available' | 'reserved' | 'sold';

export interface PlotItem {
  id: string;
  locationId: string;
  title: string;
  shortTitle: string;
  address: string;
  cadastre: string;
  price: number;
  areaSotok: number;
  areaSqm: number;
  landUse: string;
  status: PlotStatus;
  statusNote: string;
  /** Hide plot from public catalog while keeping it in owner admin */
  hidden?: boolean;
  /** [longitude, latitude] */
  coords: [number, number];
  /** Optional real boundary polygon in [lon, lat][] */
  polygon?: [number, number][];
  /** Optional adjacent available plot polygon */
  adjacentPolygon?: [number, number][];
  adjacentNote?: string;
  communications: {
    gas: string;
    electricity: string;
    road: string;
  };
  documents: string[];
  highlights: string[];
  description: string;
  photos: { src: string; caption: string }[];
}

export interface LocationItem {
  id: string;
  name: string;
  shortName: string;
  district: string;
  direction: string;
  driveTime: string;
  /** [longitude, latitude] */
  coords: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  summary: string;
  features: string[];
  coverPhoto: string;
  plots: PlotItem[];
}

export interface SiteConfig {
  brand: string;
  brandLine1: string;
  brandLine2: string;
  subtitle: string;
  phoneDisplay: string;
  phoneHref: string;
  whatsappPhone: string;
  telegramUrl: string;
  maxUrl: string;
  maxProfileUrl: string;
  ymCounterId?: number;
  overviewCenter: [number, number];
  overviewZoom: number;
}

export interface CatalogData {
  siteConfig: SiteConfig;
  locations: LocationItem[];
}

export const INITIAL_CATALOG: CatalogData = rawCatalog as unknown as CatalogData;

export const SITE_CONFIG: SiteConfig = INITIAL_CATALOG.siteConfig;
export const LOCATIONS: LocationItem[] = INITIAL_CATALOG.locations;
export const ALL_PLOTS: PlotItem[] = LOCATIONS.flatMap((loc) => loc.plots);

export function filterVisibleLocations(locations: LocationItem[]): LocationItem[] {
  return locations
    .map((loc) => ({
      ...loc,
      plots: loc.plots.filter((p) => !p.hidden),
    }))
    .filter((loc) => loc.plots.length > 0);
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
}

export function formatShortPrice(value: number): string {
  if (value >= 1_000_000) {
    const mln = value / 1_000_000;
    return `${mln.toFixed(2).replace('.', ',').replace(/,?0+$/, '')} млн ₽`;
  }
  return `${Math.round(value / 1000)} тыс. ₽`;
}

export function formatPricePerSotka(price: number, sotok: number): string {
  if (!sotok) return '';
  const per = Math.round(price / sotok / 1000);
  return `${new Intl.NumberFormat('ru-RU').format(per)} тыс. ₽ за сотку`;
}

export function getYandexMapsUrl(coords: [number, number]): string {
  const [lon, lat] = coords;
  return `https://yandex.ru/maps/?pt=${lon},${lat}&z=16&l=sat,skl`;
}

export function buildPlotInquiryText(
  plot?: PlotItem,
  location?: LocationItem
): string {
  const url = typeof window !== 'undefined' ? window.location.href : '';
  return plot
    ? `Здравствуйте! Интересует участок ${location?.name ?? ''}, ${plot.title} (${plot.areaSotok} сот., кадастр ${plot.cadastre}, ${formatPrice(plot.price)}). ${url}`
    : `Здравствуйте! Смотрю ваш каталог земельных участков в Казани. Подскажите по актуальным вариантам.`;
}

export function buildTelegramUrlWithText(baseUrl: string, text: string): string {
  if (IS_REALTOR_EDITION || !baseUrl) return '';
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}text=${encodeURIComponent(text)}`;
}

export function getWhatsAppUrl(
  plot?: PlotItem,
  location?: LocationItem,
  config: SiteConfig = SITE_CONFIG
): string {
  if (IS_REALTOR_EDITION || !config.whatsappPhone) return '';
  const text = buildPlotInquiryText(plot, location);
  return `https://wa.me/${config.whatsappPhone}?text=${encodeURIComponent(text)}`;
}

export function getTelegramUrl(
  plot?: PlotItem,
  location?: LocationItem,
  config: SiteConfig = SITE_CONFIG
): string {
  if (IS_REALTOR_EDITION || !config.telegramUrl) return '';
  const text = buildPlotInquiryText(plot, location);
  return buildTelegramUrlWithText(config.telegramUrl, text);
}
