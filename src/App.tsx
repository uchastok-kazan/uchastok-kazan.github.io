import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  Phone,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  INITIAL_CATALOG,
  filterVisibleLocations,
  formatPrice,
  formatPricePerSotka,
  formatShortPrice,
  getYandexMapsUrl,
  type CatalogData,
  type LocationItem,
  type PlotItem,
} from './data/catalog';
import { IS_REALTOR_EDITION } from './edition';
import { initAnalytics, trackEvent, trackPageView } from './utils/analytics';
import { ContactButtons } from './components/ContactButtons';
import { DealInfoBlock } from './components/DealInfoBlock';
import { PlotDetail } from './components/PlotDetail';
import { PlotStoryPanel } from './components/PlotStoryPanel';
import { STORY_TABS, type StoryTabId } from './data/insights';
import {
  PORTFOLIO_LOCATIONS,
  type PortfolioLocation,
  type PortfolioStage,
} from './data/portfolio';
import { getPlotPrincipalAngle, type HousePreset } from './utils/plotGeometry';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const CompareModal = lazy(() =>
  import('./components/CompareModal').then((m) => ({ default: m.CompareModal }))
);
const KazanMap = lazy(() =>
  import('./components/KazanMap').then((m) => ({ default: m.KazanMap }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const QuizModal = lazy(() =>
  import('./components/QuizModal').then((m) => ({ default: m.QuizModal }))
);

const FAVORITES_KEY = 'vu_favorite_plots_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

type BudgetFilter = 'all' | 'under-1.5m' | '1m-2m' | 'over-2m';
type AreaFilter = 'all' | '4-7' | '7-10' | '10-20';
type FeatureTag = 'gas' | 'forest' | 'corner';

function plotMatchesFeatures(plot: PlotItem, loc: LocationItem, tag: FeatureTag): boolean {
  const blob = [
    plot.title,
    plot.description,
    plot.statusNote ?? '',
    ...plot.highlights,
    loc.name,
    loc.summary,
    ...loc.features,
  ]
    .join(' ')
    .toLowerCase();
  if (tag === 'gas') return Boolean(plot.communications.gas?.trim());
  if (tag === 'forest') return /лес|лесопосад|заповедник/.test(blob);
  if (tag === 'corner') return /углов/.test(blob);
  return true;
}

const VALID_STORY_TABS = new Set<string>(STORY_TABS.map((t) => t.id));

function parseHashState(
  locations: LocationItem[]
): { isAdmin: boolean; locationId: string | null; plotId: string | null; storyTab: StoryTabId | null } {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash) return { isAdmin: false, locationId: null, plotId: null, storyTab: null };
  const parts = hash.split('/');
  if (!IS_REALTOR_EDITION && parts[0] === 'admin') {
    return { isAdmin: true, locationId: null, plotId: null, storyTab: null };
  }
  const allPlots = locations.flatMap((l) => l.plots);
  if (parts[0] === 'plot' && parts[1]) {
    const plot = allPlots.find((p) => p.id === parts[1]);
    if (plot) {
      const tab = parts[2] && VALID_STORY_TABS.has(parts[2]) ? (parts[2] as StoryTabId) : null;
      return { isAdmin: false, locationId: plot.locationId, plotId: plot.id, storyTab: tab };
    }
  }
  if (parts[0] === 'location' && parts[1]) {
    const loc = locations.find((l) => l.id === parts[1]);
    if (loc) return { isAdmin: false, locationId: loc.id, plotId: null, storyTab: null };
  }
  return { isAdmin: false, locationId: null, plotId: null, storyTab: null };
}

export function App() {
  const [catalog, setCatalog] = useState<CatalogData>(INITIAL_CATALOG);
  const visibleLocations = useMemo(
    () => filterVisibleLocations(catalog.locations),
    [catalog.locations]
  );
  const visiblePlots = useMemo(
    () => visibleLocations.flatMap((l) => l.plots),
    [visibleLocations]
  );
  const siteConfig = catalog.siteConfig;

  const initial = useMemo(() => parseHashState(visibleLocations), []);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(initial.isAdmin);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(initial.locationId);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(initial.plotId);
  const [portfolioMode, setPortfolioMode] = useState<'active' | PortfolioStage>('active');
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string | null>(null);
  const [storyTab, setStoryTab] = useState<StoryTabId | null>(initial.storyTab);
  const [focusedPoiId, setFocusedPoiId] = useState<string | null>(null);
  const [storyHousePresetId, setStoryHousePresetId] = useState<HousePreset['id']>('8x10');
  const [storyHouseAngle, setStoryHouseAngle] = useState<number>(0);
  const [sunTrigger, setSunTrigger] = useState<number>(0);
  const [hoveredLocationId, setHoveredLocationId] = useState<string | null>(null);
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('all');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const [featureFilters, setFeatureFilters] = useState<FeatureTag[]>([]);

  const toggleFeatureFilter = useCallback((tag: FeatureTag) => {
    setFeatureFilters((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const hasActiveFilters =
    budgetFilter !== 'all' || areaFilter !== 'all' || featureFilters.length > 0;

  const resetAllFilters = useCallback(() => {
    setBudgetFilter('all');
    setAreaFilter('all');
    setFeatureFilters([]);
  }, []);

  // Mobile state
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetTouchStartY = useRef<number | null>(null);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Favorites, Comparison, 15-sec Quiz & Legal modal
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [compareOpen, setCompareOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  const toggleFavorite = useCallback((plotId: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(plotId);
      const next = exists ? prev.filter((id) => id !== plotId) : [...prev, plotId];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      trackEvent(exists ? 'favorite_remove' : 'favorite_add', { plot: plotId });
      return next;
    });
  }, []);

  const favoriteItems = useMemo(() => {
    const result: Array<{ loc: LocationItem; plot: PlotItem }> = [];
    for (const loc of visibleLocations) {
      for (const plot of loc.plots) {
        if (favorites.includes(plot.id)) result.push({ loc, plot });
      }
    }
    return result;
  }, [visibleLocations, favorites]);

  // Pull fresh catalog-data.json after initial paint so it never competes with first render
  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch(`${import.meta.env.BASE_URL}catalog-data.json?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: CatalogData | null) => {
          if (data?.locations?.length && data?.siteConfig) {
            setCatalog(data);
          }
        })
        .catch(() => {});
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const selectedLocation = useMemo(
    () => visibleLocations.find((l) => l.id === selectedLocationId) ?? null,
    [visibleLocations, selectedLocationId]
  );

  const selectedPlot = useMemo(
    () => visiblePlots.find((p) => p.id === selectedPlotId) ?? null,
    [visiblePlots, selectedPlotId]
  );

  const selectedPortfolio = useMemo(
    () => PORTFOLIO_LOCATIONS.find((p) => p.id === selectedPortfolioId) ?? null,
    [selectedPortfolioId]
  );

  const upcomingLocations = useMemo(
    () => PORTFOLIO_LOCATIONS.filter((p) => p.stage === 'upcoming'),
    []
  );
  const completedLocations = useMemo(
    () => PORTFOLIO_LOCATIONS.filter((p) => p.stage === 'completed'),
    []
  );

  // Initialize Yandex Metrika if configured
  useEffect(() => {
    initAnalytics(siteConfig.ymCounterId);
  }, [siteConfig.ymCounterId]);

  // Sync URL hash for deep links (WhatsApp / browser Back button) + virtual pageviews
  useEffect(() => {
    if (isAdminRoute) {
      if (window.location.hash !== '#/admin') {
        window.history.replaceState(null, '', '#/admin');
      }
      return;
    }
    const targetHash = selectedPlotId
      ? storyTab
        ? `#/plot/${selectedPlotId}/${storyTab}`
        : `#/plot/${selectedPlotId}`
      : selectedLocationId
        ? `#/location/${selectedLocationId}`
        : '';
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash || window.location.pathname);
    }
    trackPageView(targetHash);
    if (selectedPlotId) {
      trackEvent('view_plot', { plot: selectedPlotId, location: selectedLocationId ?? '' });
    } else if (selectedLocationId) {
      trackEvent('view_location', { location: selectedLocationId });
    }
  }, [isAdminRoute, selectedLocationId, selectedPlotId, storyTab]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashState(visibleLocations);
      setIsAdminRoute(parsed.isAdmin);
      setSelectedLocationId(parsed.locationId);
      setSelectedPlotId(parsed.plotId);
      setStoryTab(parsed.storyTab);
      setFocusedPoiId(null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [visibleLocations]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2200);
  }, []);

  const handleCopyText = useCallback(
    (value: string, message: string) => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(value).then(
          () => showToast(message),
          () => showToast(message)
        );
      } else {
        showToast(message);
      }
    },
    [showToast]
  );

  const handleSelectLocation = useCallback((loc: LocationItem) => {
    setPortfolioMode('active');
    setSelectedPortfolioId(null);
    setSelectedLocationId(loc.id);
    setStoryTab(null);
    setFocusedPoiId(null);
    if (loc.plots.length === 1) {
      setSelectedPlotId(loc.plots[0].id);
    } else {
      setSelectedPlotId(null);
    }
    setMobileSheetExpanded(false);
  }, []);

  const handleSelectPlot = useCallback((plot: PlotItem) => {
    setPortfolioMode('active');
    setSelectedPortfolioId(null);
    setSelectedLocationId(plot.locationId);
    setSelectedPlotId(plot.id);
    setStoryTab(null);
    setFocusedPoiId(null);
    setMobileSheetExpanded(true);
  }, []);

  const handleSelectPortfolio = useCallback((item: PortfolioLocation) => {
    setSelectedLocationId(null);
    setSelectedPlotId(null);
    setStoryTab(null);
    setFocusedPoiId(null);
    setPortfolioMode(item.stage);
    setSelectedPortfolioId(item.id);
    setMobileSheetExpanded(false);
    trackEvent('view_portfolio_location', { id: item.id, stage: item.stage });
  }, []);

  const handleChangePortfolioMode = useCallback((mode: 'active' | PortfolioStage) => {
    setPortfolioMode(mode);
    setSelectedPortfolioId(null);
    if (mode !== 'active') {
      setSelectedLocationId(null);
      setSelectedPlotId(null);
      setStoryTab(null);
      setFocusedPoiId(null);
      setMobileSheetExpanded(false);
    }
    trackEvent('switch_portfolio_mode', { mode });
  }, []);

  useEffect(() => {
    panelScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedLocationId, selectedPlotId, storyTab]);

  // Always align the house footprint strictly parallel to the selected plot's fence
  useEffect(() => {
    if (selectedPlot?.polygon) {
      setStoryHouseAngle(getPlotPrincipalAngle(selectedPlot.polygon));
    }
  }, [selectedPlot?.id]);

  const handleOpenStory = useCallback(
    (tab: StoryTabId = 'overview') => {
      if (selectedPlot) {
        setStoryHouseAngle(getPlotPrincipalAngle(selectedPlot.polygon));
      }
      setFocusedPoiId(null);
      setStoryTab(tab);
      setMobileView('map');
      setMobileSheetExpanded(false);
      trackEvent('story_open', { plot: selectedPlot?.id ?? '', tab });
    },
    [selectedPlot]
  );

  const handleResetOverview = useCallback(() => {
    setSelectedLocationId(null);
    setSelectedPlotId(null);
    setSelectedPortfolioId(null);
    setStoryTab(null);
    setFocusedPoiId(null);
    setMobileSheetExpanded(false);
  }, []);

  const handleBackFromPlot = useCallback(() => {
    setStoryTab(null);
    setFocusedPoiId(null);
    if (selectedLocation && selectedLocation.plots.length > 1) {
      setSelectedPlotId(null);
      setMobileSheetExpanded(false);
    } else {
      handleResetOverview();
    }
  }, [selectedLocation, handleResetOverview]);

  const filteredPlotItems = useMemo(() => {
    const items: Array<{ location: LocationItem; plot: PlotItem }> = [];
    for (const loc of visibleLocations) {
      for (const p of loc.plots) {
        if (budgetFilter === 'under-1.5m' && p.price > 1_500_000) continue;
        if (budgetFilter === '1m-2m' && (p.price < 1_000_000 || p.price > 2_000_000)) continue;
        if (budgetFilter === 'over-2m' && p.price <= 2_000_000) continue;

        if (areaFilter === '4-7' && (p.areaSotok < 4 || p.areaSotok > 7)) continue;
        if (areaFilter === '7-10' && (p.areaSotok <= 7 || p.areaSotok > 10)) continue;
        if (areaFilter === '10-20' && (p.areaSotok <= 10 || p.areaSotok > 20)) continue;

        if (featureFilters.some((tag) => !plotMatchesFeatures(p, loc, tag))) continue;
        items.push({ location: loc, plot: p });
      }
    }
    return items.sort((a, b) => a.plot.price - b.plot.price);
  }, [visibleLocations, budgetFilter, areaFilter, featureFilters]);

  const filteredLocations = useMemo(() => {
    if (!hasActiveFilters) return visibleLocations;
    const locIds = new Set(filteredPlotItems.map((i) => i.location.id));
    return visibleLocations.filter((loc) => locIds.has(loc.id));
  }, [visibleLocations, hasActiveFilters, filteredPlotItems]);

  const similarPlots = useMemo(() => {
    if (!selectedPlot) return [];
    const candidates: Array<{ location: LocationItem; plot: PlotItem; score: number }> = [];
    for (const loc of visibleLocations) {
      for (const p of loc.plots) {
        if (p.id === selectedPlot.id) continue;
        const priceDiff = Math.abs(p.price - selectedPlot.price) / Math.max(selectedPlot.price, 1);
        const areaDiff = Math.abs(p.areaSotok - selectedPlot.areaSotok) / Math.max(selectedPlot.areaSotok, 1);
        const sameLocBonus = p.locationId === selectedPlot.locationId ? -0.12 : 0;
        candidates.push({ location: loc, plot: p, score: priceDiff * 0.7 + areaDiff * 0.3 + sameLocBonus });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    return candidates.slice(0, 3).map(({ location, plot }) => ({ location, plot }));
  }, [visibleLocations, selectedPlot]);

  if (isAdminRoute) {
    return (
      <Suspense fallback={null}>
        <AdminPanel
          initialCatalog={catalog}
          onExit={() => {
            setIsAdminRoute(false);
            setSelectedLocationId(null);
            setSelectedPlotId(null);
          }}
          onCatalogUpdated={(next) => setCatalog(next)}
        />
      </Suspense>
    );
  }

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    sheetTouchStartY.current = e.touches[0]?.clientY ?? null;
    setSheetDragY(0);
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    if (sheetTouchStartY.current === null) return;
    const curY = e.touches[0]?.clientY ?? sheetTouchStartY.current;
    const dy = curY - sheetTouchStartY.current;
    // Allow natural drag range with subtle resistance
    if (mobileSheetExpanded) {
      setSheetDragY(Math.max(0, Math.min(240, dy)));
    } else {
      setSheetDragY(Math.max(-220, Math.min(200, dy)));
    }
  };

  const handleSheetTouchEnd = () => {
    if (sheetTouchStartY.current === null) return;
    const dy = sheetDragY;
    sheetTouchStartY.current = null;
    setSheetDragY(0);
    if (!mobileSheetExpanded) {
      if (dy < -36) setMobileSheetExpanded(true);
      else if (dy > 95) handleResetOverview();
    } else {
      if (dy > 48) setMobileSheetExpanded(false);
    }
  };

  const sheetOpen = Boolean(selectedLocation || selectedPortfolio);
  const workspaceClasses = [
    'workspace',
    `mobile-view-${mobileView}`,
    sheetOpen ? 'sheet-open' : '',
    mobileSheetExpanded ? 'sheet-expanded' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const activeCoords =
    selectedPlot?.coords ??
    selectedLocation?.coords ??
    selectedPortfolio?.coords ??
    siteConfig.overviewCenter;

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="site-header">
        <button
          type="button"
          className="brand-btn"
          onClick={handleResetOverview}
          aria-label="Вернуться к обзору Казани"
        >
          <span className="brand-mark" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polygon points="3 7 12 3 21 7 21 17 12 21 3 17 3 7" />
              <line x1="12" y1="3" x2="12" y2="21" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-title">
              <span className="brand-line">{siteConfig.brandLine1}</span>{' '}
              <span className="brand-line">{siteConfig.brandLine2}</span>
            </span>
            <span className="brand-sub">{siteConfig.subtitle}</span>
          </span>
        </button>

        <div className="header-actions">
          <div className="mode-switch" role="tablist" aria-label="Вид каталога">
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'map'}
              className={`mode-switch-btn ${mobileView === 'map' ? 'active' : ''}`}
              onClick={() => setMobileView('map')}
            >
              <MapIcon size={14} strokeWidth={2} />
              Карта
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'list'}
              className={`mode-switch-btn ${mobileView === 'list' ? 'active' : ''}`}
              onClick={() => setMobileView('list')}
            >
              <List size={14} strokeWidth={2} />
              Список
            </button>
          </div>

          <span className="header-stat tabular">
            {visibleLocations.length} локаций вокруг Казани
          </span>

          {!IS_REALTOR_EDITION && (
            <ContactButtons
              plot={selectedPlot}
              location={selectedLocation}
              siteConfig={siteConfig}
              onCopyText={handleCopyText}
              variant="header"
              source="header"
            />
          )}
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className={workspaceClasses}>
        <Suspense
          fallback={
            <div className="map-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#E6EEF3', color: '#16425B', fontSize: '14px', fontWeight: 500 }}>
              Загружаем карту…
            </div>
          }
        >
          <KazanMap
            locations={visibleLocations}
            siteConfig={siteConfig}
            selectedLocation={selectedLocation}
            selectedPlot={selectedPlot}
            hoveredLocationId={hoveredLocationId}
            onSelectLocation={handleSelectLocation}
            onSelectPlot={handleSelectPlot}
            onResetOverview={handleResetOverview}
            onOpenQuiz={() => {
              trackEvent('quiz_open');
              setQuizOpen(true);
            }}
            onNotify={showToast}
            storyTab={storyTab}
            focusedPoiId={focusedPoiId}
            storyHousePresetId={storyHousePresetId}
            storyHouseAngle={storyHouseAngle}
            sunTrigger={sunTrigger}
            portfolioMode={portfolioMode}
            onChangePortfolioMode={handleChangePortfolioMode}
            portfolioLocations={PORTFOLIO_LOCATIONS}
            selectedPortfolio={selectedPortfolio}
            onSelectPortfolio={handleSelectPortfolio}
          />
        </Suspense>

        <aside
          className="side-panel"
          aria-label="Каталог локаций и участков"
          style={
            sheetDragY !== 0
              ? { transform: `translateY(${sheetDragY}px)`, transition: 'none' }
              : undefined
          }
        >
          {/* Mobile sheet expand/collapse header with tactile swipe handle */}
          {mobileView === 'map' && sheetOpen && (
            <div
              className="mobile-sheet-toggle"
              onTouchStart={handleSheetTouchStart}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
            >
              <span className="sheet-pill-handle" aria-hidden="true" />
              <div className="mobile-sheet-actions">
                <button
                  type="button"
                  className="sheet-grab-btn"
                  onClick={() => setMobileSheetExpanded((v) => !v)}
                >
                  {mobileSheetExpanded ? (
                    <>
                      <ChevronDown size={16} strokeWidth={2} />
                      Показать карту
                    </>
                  ) : (
                    <>
                      <ChevronUp size={16} strokeWidth={2} />
                      Развернуть карточку
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="sheet-grab-btn"
                  onClick={handleResetOverview}
                >
                  Закрыть
                </button>
              </div>
            </div>
          )}

          <div className="panel-scroll" ref={panelScrollRef}>
            {/* VIEW 1: PLOT STORY OR PLOT DETAIL */}
            {selectedLocation && selectedPlot && storyTab ? (
              <PlotStoryPanel
                location={selectedLocation}
                plot={selectedPlot}
                activeTab={storyTab}
                focusedPoiId={focusedPoiId}
                housePresetId={storyHousePresetId}
                onChangeTab={(tab) => {
                  if (tab === 'buildable') {
                    setStoryHouseAngle(getPlotPrincipalAngle(selectedPlot.polygon));
                  }
                  setFocusedPoiId(null);
                  setStoryTab(tab);
                  setMobileSheetExpanded(false);
                }}
                onFocusPoi={(poiId) => setFocusedPoiId(poiId)}
                onChangeHousePreset={(id) => setStoryHousePresetId(id)}
                onRotateHouse={() => setStoryHouseAngle((a) => (a + 90) % 360)}
                onToggleSun={() => setSunTrigger((n) => n + 1)}
                onCloseStory={() => {
                  setStoryTab(null);
                  setFocusedPoiId(null);
                  setMobileSheetExpanded(true);
                  requestAnimationFrame(() => {
                    panelScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  });
                }}
                onCopyText={handleCopyText}
              />
            ) : selectedLocation && selectedPlot ? (
              <PlotDetail
                location={selectedLocation}
                plot={selectedPlot}
                siteConfig={siteConfig}
                isFavorite={favorites.includes(selectedPlot.id)}
                similarPlots={similarPlots}
                onSelectPlot={handleSelectPlot}
                onToggleFavorite={(id) => {
                  const adding = !favorites.includes(id);
                  toggleFavorite(id);
                  showToast(adding ? 'Добавлено в сравнение' : 'Убрано из сравнения');
                }}
                onBack={handleBackFromPlot}
                onCopyText={handleCopyText}
                onOpenStory={handleOpenStory}
              />
            ) : selectedLocation ? (
              /* VIEW 2: LOCATION WITH MULTIPLE PLOTS */
              <div>
                <div className="back-bar">
                  <button
                    type="button"
                    className="back-btn"
                    onClick={handleResetOverview}
                  >
                    <ArrowLeft size={16} strokeWidth={2} />
                    Все локации
                  </button>

                  <button
                    type="button"
                    className="icon-action-btn"
                    onClick={() => {
                      trackEvent('click_share', { location: selectedLocation.id });
                      handleCopyText(
                        `${window.location.origin}${window.location.pathname}#/location/${selectedLocation.id}`,
                        'Ссылка на локацию скопирована'
                      );
                    }}
                  >
                    <Share2 size={14} strokeWidth={2} />
                    Поделиться
                  </button>
                </div>

                <h1 className="panel-heading">{selectedLocation.name}</h1>
                <p className="panel-lead">
                  {selectedLocation.district} — {selectedLocation.driveTime}.{' '}
                  {selectedLocation.summary}
                </p>

                <ul className="feature-list">
                  {selectedLocation.features.map((feat) => (
                    <li key={feat}>
                      <Check size={16} strokeWidth={2.2} className="feature-icon" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <div className="plots-head-row">
                  <h2 className="plots-section-title">
                    Участки ({selectedLocation.plots.length})
                  </h2>
                  {favoriteItems.length > 0 && (
                    <button
                      type="button"
                      className="compare-pill-btn"
                      onClick={() => setCompareOpen(true)}
                    >
                      <Heart size={13} fill="currentColor" />
                      Сравнить ({favoriteItems.length})
                    </button>
                  )}
                </div>

                <div className="plot-list">
                  {selectedLocation.plots.map((plot) => {
                    const isFav = favorites.includes(plot.id);
                    return (
                      <div key={plot.id} className="plot-card-wrap">
                        <button
                          type="button"
                          className="plot-card"
                          onClick={() => handleSelectPlot(plot)}
                        >
                          <div className="plot-card-media">
                            <img src={plot.photos[0]?.src} alt={plot.title} loading="lazy" />
                            {plot.statusNote?.trim() ? (
                              <span className="status-badge">
                                <span className={`status-dot ${plot.status}`} />
                                {plot.statusNote}
                              </span>
                            ) : null}
                          </div>
                          <div className="plot-card-body">
                            <div className="plot-card-title">{plot.title}</div>
                            <div className="plot-card-price-row">
                              <span className="plot-card-price tabular">
                                {formatPrice(plot.price)}
                              </span>
                              <span className="plot-card-per tabular">
                                {formatPricePerSotka(plot.price, plot.areaSotok)}
                              </span>
                            </div>
                            <div className="plot-card-specs tabular">
                              <span>{String(plot.areaSotok).replace('.', ',')} соток</span>
                              <span>ИЖС</span>
                              <span>{plot.cadastre}</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          className={`plot-card-fav ${isFav ? 'is-fav' : ''}`}
                          aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(plot.id);
                            showToast(isFav ? 'Убрано из сравнения' : 'Добавлено в сравнение');
                          }}
                        >
                          <Heart size={16} strokeWidth={2.2} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : selectedPortfolio ? (
              /* VIEW 2B: UPCOMING OR COMPLETED PORTFOLIO LOCATION */
              <div className="portfolio-detail">
                <div className="back-bar">
                  <button
                    type="button"
                    className="back-btn"
                    onClick={() => setSelectedPortfolioId(null)}
                  >
                    <ArrowLeft size={16} strokeWidth={2} />
                    {selectedPortfolio.stage === 'upcoming'
                      ? 'Все в резерве'
                      : 'Все реализованные'}
                  </button>

                  <a
                    href={getYandexMapsUrl(selectedPortfolio.coords)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-action-btn"
                  >
                    <MapPin size={14} strokeWidth={2} />
                    Яндекс Карты
                  </a>
                </div>

                <span className={`portfolio-stage-pill is-${selectedPortfolio.stage}`}>
                  {selectedPortfolio.stage === 'upcoming'
                    ? 'В резерве · по запросу'
                    : 'Реализованная локация ✓'}
                </span>

                <h1 className="panel-heading" style={{ marginTop: 8 }}>
                  {selectedPortfolio.name}
                </h1>
                <p className="panel-lead">
                  {selectedPortfolio.district}. {selectedPortfolio.summary}
                </p>

                <div className="portfolio-info-box">
                  <div className="portfolio-info-title">
                    {selectedPortfolio.stage === 'upcoming'
                      ? 'Участки в резерве — продажа по запросу'
                      : 'Опыт работы по направлению'}
                  </div>
                  <p className="portfolio-info-text">
                    {selectedPortfolio.stage === 'upcoming'
                      ? IS_REALTOR_EDITION
                        ? 'Участки находятся в резерве и пока не выставлены в открытую продажу. Если интересует именно это направление — уточняйте наличие и условия по запросу.'
                        : 'Участки находятся в нашем резерве и пока не выставлены в открытую продажу. Если вам интересно именно это направление — напишите, обсудим варианты и цену индивидуально.'
                      : 'В этом направлении уже реализованы земельные участки. Основной актуальный выбор сейчас открыт в 5 текущих локациях вокруг Казани.'}
                  </p>

                  {selectedPortfolio.stage === 'upcoming' && !IS_REALTOR_EDITION && (
                    <div className="portfolio-cta-row">
                      <a
                        href={`https://wa.me/${siteConfig.whatsappPhone}?text=${encodeURIComponent(
                          `Здравствуйте! Интересует локация из резерва ${selectedPortfolio.name} (${selectedPortfolio.district}). Можно обсудить варианты и цену?`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portfolio-wa-btn"
                        onClick={() =>
                          trackEvent('click_whatsapp_upcoming', { id: selectedPortfolio.id })
                        }
                      >
                        Узнать условия в WhatsApp
                      </a>
                      {(siteConfig.maxProfileUrl || siteConfig.maxUrl) ? (
                        <a
                          href={siteConfig.maxProfileUrl || siteConfig.maxUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="portfolio-max-btn"
                          onClick={() =>
                            trackEvent('click_max_upcoming', { id: selectedPortfolio.id })
                          }
                        >
                          Написать в MAX
                        </a>
                      ) : null}
                    </div>
                  )}

                  <button
                    type="button"
                    className="portfolio-active-btn"
                    onClick={() => handleChangePortfolioMode('active')}
                  >
                    Смотреть {visibleLocations.length} локаций в продаже сейчас →
                  </button>
                </div>
              </div>
            ) : (
              /* VIEW 3: OVERVIEW OF ALL KAZAN LOCATIONS */
              <div>
                <h1 className="panel-heading">Земельные участки в Казани и пригороде</h1>
                <p className="panel-lead">
                  Выберите посёлок на карте или в списке ниже - откроется спутниковый вид,
                  реальные границы, кадастровые номера, фото и документы.
                </p>

                <div className="panel-portfolio-tabs" role="tablist" aria-label="Статус локаций">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portfolioMode === 'active'}
                    className={`panel-port-tab ${portfolioMode === 'active' ? 'active' : ''}`}
                    onClick={() => handleChangePortfolioMode('active')}
                  >
                    В продаже · {visibleLocations.length}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portfolioMode === 'upcoming'}
                    className={`panel-port-tab is-upcoming ${portfolioMode === 'upcoming' ? 'active' : ''}`}
                    onClick={() => handleChangePortfolioMode('upcoming')}
                  >
                    Резерв · {upcomingLocations.length}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portfolioMode === 'completed'}
                    className={`panel-port-tab is-completed ${portfolioMode === 'completed' ? 'active' : ''}`}
                    onClick={() => handleChangePortfolioMode('completed')}
                  >
                    Реализовано · {completedLocations.length}
                  </button>
                </div>

                {portfolioMode !== 'active' ? (
                  <div className="portfolio-list-wrap">
                    <p className="portfolio-list-note">
                      {portfolioMode === 'upcoming'
                        ? 'Участки в резерве — пока не выставлены в открытую продажу, но доступны к обсуждению по запросу.'
                        : 'Посёлки вокруг Казани, в которых уже реализованы земельные участки.'}
                    </p>
                    <div className="portfolio-list">
                      {(portfolioMode === 'upcoming' ? upcomingLocations : completedLocations).map(
                        (item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`portfolio-row is-${item.stage}`}
                            onClick={() => {
                              handleSelectPortfolio(item);
                              setMobileView('map');
                            }}
                          >
                            <div className="portfolio-row-head">
                              <span className="portfolio-row-title">{item.name}</span>
                              <span className={`portfolio-row-badge is-${item.stage}`}>
                                {item.stage === 'upcoming' ? 'По запросу' : 'Реализовано ✓'}
                              </span>
                            </div>
                            <div className="portfolio-row-district">{item.district}</div>
                            <div className="portfolio-row-sub">{item.note}</div>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ) : (
                  <>

                <div className="quiz-cta-row">
                  <button
                    type="button"
                    className="quiz-launch-btn"
                    onClick={() => {
                      trackEvent('quiz_open');
                      setQuizOpen(true);
                    }}
                  >
                    <Sparkles size={15} strokeWidth={2.2} />
                    <span>Подобрать участок за 15 сек</span>
                  </button>
                  {favoriteItems.length > 0 && (
                    <button
                      type="button"
                      className="compare-pill-btn"
                      onClick={() => setCompareOpen(true)}
                    >
                      <Heart size={14} fill="currentColor" />
                      <span>Сравнить ({favoriteItems.length})</span>
                    </button>
                  )}
                </div>

                <div className="filter-panel" aria-label="Фильтры участков">
                  <div className="filter-row" role="group" aria-label="Фильтр по цене">
                    <button
                      type="button"
                      className={`filter-pill ${budgetFilter === 'under-1.5m' ? 'active' : ''}`}
                      onClick={() => setBudgetFilter((v) => (v === 'under-1.5m' ? 'all' : 'under-1.5m'))}
                    >
                      До 1,5 млн
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${budgetFilter === '1m-2m' ? 'active' : ''}`}
                      onClick={() => setBudgetFilter((v) => (v === '1m-2m' ? 'all' : '1m-2m'))}
                    >
                      1–2 млн
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${budgetFilter === 'over-2m' ? 'active' : ''}`}
                      onClick={() => setBudgetFilter((v) => (v === 'over-2m' ? 'all' : 'over-2m'))}
                    >
                      От 2 млн
                    </button>
                  </div>

                  <div className="filter-row" role="group" aria-label="Фильтр по площади и особенностям">
                    <button
                      type="button"
                      className={`filter-pill ${areaFilter === '4-7' ? 'active' : ''}`}
                      onClick={() => setAreaFilter((v) => (v === '4-7' ? 'all' : '4-7'))}
                    >
                      4–7 сот.
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${areaFilter === '7-10' ? 'active' : ''}`}
                      onClick={() => setAreaFilter((v) => (v === '7-10' ? 'all' : '7-10'))}
                    >
                      7–10 сот.
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${areaFilter === '10-20' ? 'active' : ''}`}
                      onClick={() => setAreaFilter((v) => (v === '10-20' ? 'all' : '10-20'))}
                    >
                      10–20 сот.
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${featureFilters.includes('gas') ? 'active' : ''}`}
                      onClick={() => toggleFeatureFilter('gas')}
                    >
                      С газом
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${featureFilters.includes('forest') ? 'active' : ''}`}
                      onClick={() => toggleFeatureFilter('forest')}
                    >
                      У леса
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${featureFilters.includes('corner') ? 'active' : ''}`}
                      onClick={() => toggleFeatureFilter('corner')}
                    >
                      Угловой
                    </button>
                  </div>

                  {hasActiveFilters && (
                    <div className="filter-summary-row">
                      <span>Найдено участков: {filteredPlotItems.length}</span>
                      <button type="button" className="filter-reset-btn" onClick={resetAllFilters}>
                        Сбросить
                      </button>
                    </div>
                  )}
                </div>

                {hasActiveFilters ? (
                  filteredPlotItems.length === 0 ? (
                    <div className="filter-empty">
                      По выбранным параметрам участков нет. Попробуйте убрать один из фильтров.
                    </div>
                  ) : (
                    <div className="plot-list">
                      {filteredPlotItems.map(({ location: loc, plot }) => {
                        const isFav = favorites.includes(plot.id);
                        return (
                          <div key={plot.id} className="plot-card-wrap">
                            <button
                              type="button"
                              className="plot-card"
                              onClick={() => handleSelectPlot(plot)}
                            >
                              <div className="plot-card-media">
                                <img src={plot.photos[0]?.src || loc.coverPhoto} alt={plot.title} loading="lazy" />
                                {plot.statusNote?.trim() ? (
                                  <span className="status-badge">
                                    <span className={`status-dot ${plot.status}`} />
                                    {plot.statusNote}
                                  </span>
                                ) : null}
                              </div>
                              <div className="plot-card-body">
                                <div className="plot-card-loc-tag">{loc.shortName}</div>
                                <div className="plot-card-title">{plot.title}</div>
                                <div className="plot-card-price-row">
                                  <span className="plot-card-price tabular">
                                    {formatPrice(plot.price)}
                                  </span>
                                  <span className="plot-card-per tabular">
                                    {formatPricePerSotka(plot.price, plot.areaSotok)}
                                  </span>
                                </div>
                                <div className="plot-card-specs tabular">
                                  <span>{String(plot.areaSotok).replace('.', ',')} соток</span>
                                  <span>ИЖС</span>
                                  <span>{plot.cadastre}</span>
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              className={`plot-card-fav ${isFav ? 'is-fav' : ''}`}
                              aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(plot.id);
                                showToast(isFav ? 'Убрано из сравнения' : 'Добавлено в сравнение');
                              }}
                            >
                              <Heart size={15} strokeWidth={2.1} fill={isFav ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="loc-list">
                    {filteredLocations.map((loc) => {
                      const minPrice = Math.min(...loc.plots.map((p) => p.price));
                      const countLabel =
                        loc.plots.length % 10 === 1 && loc.plots.length % 100 !== 11
                          ? `${loc.plots.length} участок`
                          : loc.plots.length % 10 >= 2 &&
                              loc.plots.length % 10 <= 4 &&
                              (loc.plots.length % 100 < 10 || loc.plots.length % 100 >= 20)
                            ? `${loc.plots.length} участка`
                            : `${loc.plots.length} участков`;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          className="loc-row"
                          onClick={() => handleSelectLocation(loc)}
                          onMouseEnter={() => setHoveredLocationId(loc.id)}
                          onMouseLeave={() => setHoveredLocationId(null)}
                        >
                          <img
                            className="loc-thumb"
                            src={loc.coverPhoto}
                            alt={loc.name}
                            loading="lazy"
                          />
                          <div className="loc-row-body">
                            <div className="loc-row-head">
                              <span className="loc-row-title">{loc.name}</span>
                              <span className="loc-row-count">{countLabel}</span>
                            </div>
                            <div className="loc-row-district">{loc.district}</div>
                            <div className="loc-row-meta">
                              <span className="loc-row-price tabular">
                                {loc.plots.length > 1
                                  ? `от ${formatShortPrice(minPrice)}`
                                  : formatPrice(minPrice)}
                              </span>
                              <span className="loc-row-drive">{loc.direction}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <DealInfoBlock />
                  </>
                )}
              </div>
            )}

            <footer className="legal-note">
              Информация не является публичной офертой (ст. 437 ГК РФ).{' '}
              <button
                type="button"
                className="legal-note-btn"
                onClick={() => setLegalOpen(true)}
              >
                Правовая информация
              </button>
              .
            </footer>
          </div>

          {/* Sticky Contact / Action Footer (desktop only; hidden on mobile so reading area gets full screen) */}
          {!IS_REALTOR_EDITION ? (
            <div className="panel-footer">
              <ContactButtons
                plot={selectedPlot}
                location={selectedLocation}
                siteConfig={siteConfig}
                onCopyText={handleCopyText}
                variant="compact"
                source="footer"
              />

              <div className="footer-action-row">
                {selectedPlot || selectedLocation ? (
                  <a
                    href={getYandexMapsUrl(activeCoords)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-compact"
                    onClick={() =>
                      trackEvent('click_yandex_maps', {
                        plot: selectedPlot?.id ?? selectedLocation?.id ?? 'catalog',
                      })
                    }
                  >
                    <MapPin size={15} strokeWidth={2} />
                    Яндекс Карты
                  </a>
                ) : null}

                <a
                  href={siteConfig.phoneHref}
                  className="btn-secondary btn-compact tabular"
                  onClick={() =>
                    trackEvent('click_phone', {
                      source: 'footer',
                      plot: selectedPlot?.id ?? selectedLocation?.id ?? 'catalog',
                    })
                  }
                >
                  <Phone size={15} strokeWidth={2} />
                  {siteConfig.phoneDisplay}
                </a>
              </div>
            </div>
          ) : selectedPlot || selectedLocation ? (
            <div className="panel-footer">
              <div className="footer-action-row">
                <a
                  href={getYandexMapsUrl(activeCoords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary btn-compact"
                  onClick={() =>
                    trackEvent('click_yandex_maps', {
                      plot: selectedPlot?.id ?? selectedLocation?.id ?? 'catalog',
                    })
                  }
                >
                  <MapPin size={15} strokeWidth={2} />
                  Яндекс Карты
                </a>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => {
                    const shareHash = selectedPlot
                      ? `#/plot/${selectedPlot.id}`
                      : `#/location/${selectedLocation!.id}`;
                    trackEvent('click_share', {
                      plot: selectedPlot?.id ?? selectedLocation?.id ?? 'catalog',
                    });
                    handleCopyText(
                      `${window.location.origin}${window.location.pathname}${shareHash}`,
                      selectedPlot ? 'Ссылка на участок скопирована' : 'Ссылка на локацию скопирована'
                    );
                  }}
                >
                  <Share2 size={15} strokeWidth={2} />
                  Поделиться
                </button>
              </div>
            </div>
          ) : null}
        </aside>
      </main>

      <Suspense fallback={null}>
        {compareOpen && (
          <CompareModal
            items={favoriteItems}
            siteConfig={siteConfig}
            onClose={() => setCompareOpen(false)}
            onRemove={(id) => toggleFavorite(id)}
            onSelectPlot={(plot) => {
              setMobileView('map');
              handleSelectPlot(plot);
            }}
            onCopyText={handleCopyText}
          />
        )}

        {quizOpen && (
          <QuizModal
            locations={visibleLocations}
            siteConfig={siteConfig}
            onClose={() => setQuizOpen(false)}
            onSelectPlot={(plot) => {
              setMobileView('map');
              handleSelectPlot(plot);
            }}
            onCopyText={handleCopyText}
          />
        )}

        {legalOpen && (
          <LegalModal onClose={() => setLegalOpen(false)} />
        )}
      </Suspense>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
