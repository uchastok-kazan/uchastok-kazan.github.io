import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  GraduationCap,
  Home,
  MapPin,
  Mountain,
  RotateCw,
  Share2,
  Sparkles,
  Sun,
  Trees,
} from 'lucide-react';
import {
  formatPrice,
  type LocationItem,
  type PlotItem,
} from '../data/catalog';
import {
  STORY_TABS,
  getPlotInsight,
  type PlotInfraItem,
  type StoryTabId,
} from '../data/insights';
import { HOUSE_PRESETS, type HousePreset } from '../utils/plotGeometry';
import { trackEvent } from '../utils/analytics';

interface PlotStoryPanelProps {
  location: LocationItem;
  plot: PlotItem;
  activeTab: StoryTabId;
  focusedPoiId: string | null;
  housePresetId: HousePreset['id'];
  onChangeTab: (tab: StoryTabId) => void;
  onFocusPoi: (poiId: string | null) => void;
  onChangeHousePreset: (id: HousePreset['id']) => void;
  onRotateHouse: () => void;
  onToggleSun: () => void;
  onCloseStory: () => void;
  onCopyText: (value: string, message: string) => void;
}

const TAB_ICONS: Record<StoryTabId, typeof Sparkles> = {
  overview: Sparkles,
  buildable: Home,
  neighborhood: Building2,
  schools: GraduationCap,
  terrain: Mountain,
  nature: Trees,
};

const KIND_BADGE: Record<PlotInfraItem['kind'], { text: string; cls: string }> = {
  edu: { text: 'Образование', cls: 'is-edu' },
  med: { text: 'Медицина', cls: 'is-med' },
  mosque: { text: 'Мечеть', cls: 'is-mosque' },
  bus: { text: 'Транспорт', cls: 'is-bus' },
  shop: { text: 'Магазин', cls: 'is-shop' },
};

export function PlotStoryPanel({
  location,
  plot,
  activeTab,
  focusedPoiId,
  housePresetId,
  onChangeTab,
  onFocusPoi,
  onChangeHousePreset,
  onRotateHouse,
  onToggleSun,
  onCloseStory,
  onCopyText,
}: PlotStoryPanelProps) {
  const insight = getPlotInsight(plot.id);
  const activeIdx = STORY_TABS.findIndex((t) => t.id === activeTab);
  const currentMeta = STORY_TABS[activeIdx] ?? STORY_TABS[0];
  const prevTab = activeIdx > 0 ? STORY_TABS[activeIdx - 1] : null;
  const nextTab = activeIdx < STORY_TABS.length - 1 ? STORY_TABS[activeIdx + 1] : null;

  const selectedHouse = HOUSE_PRESETS.find((p) => p.id === housePresetId) ?? HOUSE_PRESETS[1];
  const houseFootprintSqm = selectedHouse.widthM * selectedHouse.lengthM;
  const freeYardSqm = Math.max(0, plot.areaSqm - houseFootprintSqm);

  const handleShareStory = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/plot/${plot.id}/${activeTab}`;
    trackEvent('click_share_story', { plot: plot.id, tab: activeTab });
    onCopyText(shareUrl, 'Ссылка на интерактивный разбор скопирована');
  };

  if (!insight) return null;

  return (
    <div className="story-panel">
      {/* Top bar: back to full description + progress + share */}
      <div className="story-top-bar">
        <button type="button" className="back-btn" onClick={onCloseStory}>
          <ArrowLeft size={15} strokeWidth={2.1} />
          К карточке участка
        </button>

        <div className="story-top-right">
          <span className="story-step-pill tabular">
            {activeIdx + 1} / {STORY_TABS.length}
          </span>
          <button type="button" className="icon-action-btn" onClick={handleShareStory}>
            <Share2 size={14} strokeWidth={2} />
            Поделиться
          </button>
        </div>
      </div>

      {/* Tap-through Story Tabs (Land id style) */}
      <div className="story-tabs" role="tablist" aria-label="Разделы интерактивного разбора участка">
        {STORY_TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`story-tab-chip ${isActive ? 'active' : ''}`}
              onClick={() => {
                trackEvent('story_tab_select', { plot: plot.id, tab: tab.id });
                onChangeTab(tab.id);
              }}
            >
              <Icon size={13} strokeWidth={2.2} />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Story Slide Header */}
      <div className="story-head">
        <div className="story-eyebrow">
          {location.shortName} · {plot.title}
        </div>
        <h3 className="story-title">{currentMeta.title}</h3>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="story-body">
          <div className="story-metrics">
            <div className="story-metric">
              <span>Площадь</span>
              <strong className="tabular">{String(plot.areaSotok).replace('.', ',')} сот.</strong>
            </div>
            <div className="story-metric">
              <span>Габариты</span>
              <strong className="tabular">{insight.dimensions.label}</strong>
            </div>
            <div className="story-metric">
              <span>Цена</span>
              <strong className="tabular">{formatPrice(plot.price)}</strong>
            </div>
          </div>

          <p className="story-summary">{insight.overviewNote}</p>

          <div className="story-quick-facts">
            {plot.communications.gas?.trim() ? (
              <div className="story-fact-row">
                <span>Газ</span>
                <strong>{plot.communications.gas}</strong>
              </div>
            ) : null}
            <div className="story-fact-row">
              <span>Электричество</span>
              <strong>{plot.communications.electricity}</strong>
            </div>
            <div className="story-fact-row">
              <span>Дорога</span>
              <strong>{plot.communications.road}</strong>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUILDABLE AREA & TOP-DOWN FLAT HOUSE */}
      {activeTab === 'buildable' && (
        <div className="story-body">
          <div className="story-metrics">
            <div className="story-metric">
              <span>Зона застройки</span>
              <strong className="tabular">~{insight.dimensions.buildableAreaSqm} м²</strong>
            </div>
            <div className="story-metric">
              <span>Пятно дома</span>
              <strong className="tabular">{houseFootprintSqm} м²</strong>
            </div>
            <div className="story-metric">
              <span>Свободный двор</span>
              <strong className="tabular">~{freeYardSqm} м²</strong>
            </div>
          </div>

          <div className="story-house-bar">
            {HOUSE_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className={`story-size-btn ${housePresetId === pr.id ? 'active' : ''}`}
                onClick={() => onChangeHousePreset(pr.id)}
              >
                {pr.label}
              </button>
            ))}
            <button
              type="button"
              className="story-size-btn story-rotate-btn"
              onClick={onRotateHouse}
              title="Повернуть чертёж дома на 90°"
            >
              <RotateCw size={13} strokeWidth={2.2} />
              90°
            </button>
          </div>

          <div className="story-legend">
            <span><i className="leg-dot is-zone" /> Зона застройки (отступ 3 м)</span>
            <span><i className="leg-dot is-house" /> Дом {selectedHouse.label}</span>
            <span><i className="leg-dot is-terrace" /> Тамбур и терраса</span>
          </div>

          <p className="story-summary">{insight.dimensions.summary}</p>
        </div>
      )}

      {/* TAB 3: NEIGHBORHOOD / NSPD HOUSES */}
      {activeTab === 'neighborhood' && (
        <div className="story-body">
          <div className="story-metrics">
            <div className="story-metric">
              <span>Домов в 150 м</span>
              <strong className="tabular">{insight.neighborhood.houses150m}</strong>
            </div>
            <div className="story-metric">
              <span>Домов в 300 м</span>
              <strong className="tabular">{insight.neighborhood.houses300m}</strong>
            </div>
            <div className="story-metric">
              <span>Домов в 800 м</span>
              <strong className="tabular">{insight.neighborhood.houses800m}</strong>
            </div>
          </div>

          <div className="story-legend">
            <span><i className="leg-dot is-nspd-house" /> Построенные дома (НСПД)</span>
            <span><i className="leg-dot is-radius" /> Радиус 300 м</span>
          </div>

          <p className="story-summary">{insight.neighborhood.summary}</p>
        </div>
      )}

      {/* TAB 4: SCHOOLS & INFRASTRUCTURE WITH MAP RAYS */}
      {activeTab === 'schools' && (
        <div className="story-body">
          <p className="story-summary">{insight.infrastructure.summary}</p>

          <div className="story-poi-list">
            {insight.infrastructure.items.map((item) => {
              const badge = KIND_BADGE[item.kind];
              const isFocused = focusedPoiId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`story-poi-row ${isFocused ? 'active' : ''}`}
                  onClick={() => {
                    trackEvent('story_poi_focus', { plot: plot.id, poi: item.id });
                    onFocusPoi(isFocused ? null : item.id);
                  }}
                >
                  <div className="story-poi-main">
                    <span className={`story-poi-tag ${badge.cls}`}>{badge.text}</span>
                    <strong className="story-poi-name">{item.label}</strong>
                  </div>
                  <div className="story-poi-dist tabular">
                    <span>{item.distLabel}</span>
                    <small>
                      {item.walkMin ? `${item.walkMin} мин пешком` : `~${item.driveMin} мин авто`}
                    </small>
                  </div>
                  <MapPin size={14} className="story-poi-pin" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: REAL 3D TERRAIN & CONTOUR LINES */}
      {activeTab === 'terrain' && (
        <div className="story-body">
          <div className="story-metrics">
            <div className="story-metric">
              <span>Рельеф</span>
              <strong>{insight.terrain.slopeLabel}</strong>
            </div>
            <div className="story-metric">
              <span>Вода</span>
              <strong>{insight.terrain.drainageLabel}</strong>
            </div>
            <div className="story-metric">
              <span>Фундамент</span>
              <strong>{insight.terrain.foundationLabel}</strong>
            </div>
          </div>

          <div className="story-legend">
            <span><i className="leg-dot is-cnt-high" /> Выше участка</span>
            <span><i className="leg-dot is-cnt-mid" /> Уровень участка</span>
            <span><i className="leg-dot is-cnt-low" /> Ниже участка</span>
          </div>

          <p className="story-summary">{insight.terrain.summary}</p>

          <div className="story-hint-box">
            <Compass size={14} strokeWidth={2.1} />
            <span>
              Включён 3D-рельеф — покрутите карту пальцами или мышкой, чтобы увидеть, как расположен участок на местности.
            </span>
          </div>
        </div>
      )}

      {/* TAB 6: NATURE — LAKES, RIVERS, FORESTS & SUN */}
      {activeTab === 'nature' && (
        <div className="story-body">
          <div className="story-tag-row">
            {insight.nature.tags.map((t) => (
              <span key={t} className="story-env-tag">{t}</span>
            ))}
          </div>

          <p className="story-summary">{insight.nature.summary}</p>

          <div className="story-poi-list">
            {(insight.nature.spots ?? []).map((sp) => {
              const isFocused = focusedPoiId === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  className={`story-poi-row ${isFocused ? 'active' : ''}`}
                  onClick={() => {
                    trackEvent('story_nature_focus', { plot: plot.id, spot: sp.id });
                    onFocusPoi(isFocused ? null : sp.id);
                  }}
                >
                  <div className="story-poi-main">
                    <span className={`story-poi-tag ${sp.kind === 'water' ? 'is-water' : 'is-forest'}`}>
                      {sp.kind === 'water' ? 'Вода · Озеро / Река' : 'Лес и природа'}
                    </span>
                    <strong className="story-poi-name">{sp.label}</strong>
                  </div>
                  <div className="story-poi-dist tabular">
                    <span>{sp.distLabel}</span>
                  </div>
                  <MapPin size={14} className="story-poi-pin" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="story-sun-btn"
            onClick={() => {
              trackEvent('story_toggle_sun', { plot: plot.id });
              onToggleSun();
            }}
          >
            <Sun size={15} strokeWidth={2.2} />
            <span>Показать ход солнца на карте</span>
          </button>
        </div>
      )}

      {/* Bottom Next / Back Slide Navigation (Land id signature UX) */}
      <div className="story-nav-footer">
        <button
          type="button"
          className="story-nav-btn"
          disabled={!prevTab}
          onClick={() => prevTab && onChangeTab(prevTab.id)}
        >
          <ArrowLeft size={15} strokeWidth={2.1} />
          <span>{prevTab ? prevTab.shortLabel : 'Начало'}</span>
        </button>

        {nextTab ? (
          <button
            type="button"
            className="story-nav-btn is-primary"
            onClick={() => onChangeTab(nextTab.id)}
          >
            <span>Далее: {nextTab.shortLabel}</span>
            <ArrowRight size={15} strokeWidth={2.1} />
          </button>
        ) : (
          <button
            type="button"
            className="story-nav-btn is-primary"
            onClick={onCloseStory}
          >
            <span>К фото и документам</span>
            <ArrowRight size={15} strokeWidth={2.1} />
          </button>
        )}
      </div>
    </div>
  );
}
