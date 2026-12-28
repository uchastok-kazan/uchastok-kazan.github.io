import { useState } from 'react';
import { ArrowLeft, Calendar, Check, Compass, Copy, Download, FileText, Heart, MapPin, MessageCircle, Share2, Sparkles } from 'lucide-react';
import {
  SITE_CONFIG,
  buildTelegramUrlWithText,
  formatPrice,
  formatPricePerSotka,
  getYandexMapsUrl,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { getPlotInsight, type StoryTabId } from '../data/insights';
import { IS_REALTOR_EDITION } from '../edition';
import { trackEvent } from '../utils/analytics';
import { downloadPlotPresentationCard } from '../utils/plotCardGenerator';
import { DealInfoBlock } from './DealInfoBlock';
import { PhotoGallery } from './PhotoGallery';

interface PlotDetailProps {
  location: LocationItem;
  plot: PlotItem;
  siteConfig?: SiteConfig;
  isFavorite: boolean;
  similarPlots?: Array<{ location: LocationItem; plot: PlotItem }>;
  onSelectPlot?: (plot: PlotItem) => void;
  onToggleFavorite: (plotId: string) => void;
  onBack: () => void;
  onCopyText: (value: string, message: string) => void;
  onOpenStory?: (tab?: StoryTabId) => void;
}

const VIEW_DAYS = ['Сегодня', 'Завтра', 'В выходные', 'На неделе'] as const;
const VIEW_TIMES = ['Утро (9–12)', 'День (12–17)', 'Вечер (17–20)'] as const;

export function PlotDetail({
  location,
  plot,
  siteConfig = SITE_CONFIG,
  isFavorite,
  similarPlots = [],
  onSelectPlot,
  onToggleFavorite,
  onBack,
  onCopyText,
  onOpenStory,
}: PlotDetailProps) {
  const insight = getPlotInsight(plot.id);
  const [schedulerOpen, setSchedulerOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string>('Завтра');
  const [selectedTime, setSelectedTime] = useState<string>('День (12–17)');
  const [downloadingCard, setDownloadingCard] = useState(false);

  const handleShare = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/plot/${plot.id}`;
    trackEvent('click_share', { plot: plot.id });
    onCopyText(shareUrl, 'Ссылка на участок скопирована');
  };

  const handleDownloadCard = async () => {
    if (downloadingCard) return;
    setDownloadingCard(true);
    try {
      trackEvent('download_plot_card', { plot: plot.id });
      await downloadPlotPresentationCard(location, plot, siteConfig);
      onCopyText(
        `${window.location.origin}${window.location.pathname}#/plot/${plot.id}`,
        'Карточка участка сохранена (PNG) — удобно переслать в мессенджер'
      );
    } finally {
      setDownloadingCard(false);
    }
  };

  const plotShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#/plot/${plot.id}`
      : '';
  const viewingText = `Здравствуйте! Хочу записаться на просмотр участка ${location.name}, ${plot.title} (${String(plot.areaSotok).replace('.', ',')} сот., ${formatPrice(plot.price)}, кадастр ${plot.cadastre}). Удобно: ${selectedDay}, ${selectedTime}. ${plotShareUrl}`;
  const viewingWaUrl = IS_REALTOR_EDITION
    ? ''
    : `https://wa.me/${siteConfig.whatsappPhone}?text=${encodeURIComponent(viewingText)}`;
  const viewingTgUrl = buildTelegramUrlWithText(siteConfig.telegramUrl, viewingText);

  const handleSendViewingMessenger = (channel: string, url: string) => {
    trackEvent('click_schedule_viewing', { channel, plot: plot.id, day: selectedDay, time: selectedTime });
    onCopyText(viewingText, `Заявка на просмотр скопирована — вставьте в ${channel}`);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const docsInquiryText = `Здравствуйте! Пришлите, пожалуйста, документы (выписку ЕГРН / ГПЗУ) и геолокацию по участку: ${location.name}, ${plot.title} (${String(plot.areaSotok).replace('.', ',')} сот., ${formatPrice(plot.price)}, кадастр ${plot.cadastre}). ${plotShareUrl}`;
  const docsWaUrl = IS_REALTOR_EDITION
    ? ''
    : `https://wa.me/${siteConfig.whatsappPhone}?text=${encodeURIComponent(docsInquiryText)}`;

  const handleCopyClientPresentation = () => {
    const comms = [
      plot.communications.gas?.trim() ? `Газ: ${plot.communications.gas}` : '',
      `Электричество: ${plot.communications.electricity}`,
      `Дорога: ${plot.communications.road}`,
    ]
      .filter(Boolean)
      .join('\n');
    const docsLine = plot.documents.filter((d) => !/комисси|посредник/i.test(d)).join('; ');
    const text = [
      `${location.name} - ${plot.title}`,
      `Площадь: ${String(plot.areaSotok).replace('.', ',')} сот. (${plot.areaSqm} м²)`,
      `Цена: ${formatPrice(plot.price)} (${formatPricePerSotka(plot.price, plot.areaSotok)})`,
      `Кадастровый номер: ${plot.cadastre}`,
      comms,
      docsLine ? `Документы: ${docsLine}` : '',
      `Карта, фото и разбор участка: ${plotShareUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    trackEvent('copy_realtor_presentation', { plot: plot.id });
    onCopyText(text, 'Презентация для клиента скопирована — можно переслать в мессенджер');
  };

  return (
    <div>
      <div className="back-bar">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={2} />
          {location.plots.length > 1 ? `Все участки: ${location.shortName}` : 'Все локации'}
        </button>

        <div className="back-bar-actions">
          <button
            type="button"
            className={`icon-action-btn fav-btn ${isFavorite ? 'is-fav' : ''}`}
            onClick={() => onToggleFavorite(plot.id)}
            aria-label={isFavorite ? 'Убрать из избранного' : 'В избранное'}
            title={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное для сравнения'}
          >
            <Heart size={14} strokeWidth={2.2} fill={isFavorite ? 'currentColor' : 'none'} />
            <span>{isFavorite ? 'В избранном' : 'Сравнить'}</span>
          </button>

          <button
            type="button"
            className="icon-action-btn"
            onClick={handleDownloadCard}
            disabled={downloadingCard}
            title="Скачать готовую картинку-презентацию участка для WhatsApp/Telegram"
          >
            <Download size={14} strokeWidth={2} />
            <span>{downloadingCard ? 'Готовим…' : 'Карточка'}</span>
          </button>

          <button type="button" className="icon-action-btn" onClick={handleShare}>
            <Share2 size={14} strokeWidth={2} />
            Поделиться
          </button>
        </div>
      </div>

      <PhotoGallery
        photos={plot.photos}
        statusLabel={plot.statusNote}
        statusKey={plot.status}
      />

      <h2 className="detail-title">
        {location.name}, {plot.title}
      </h2>

      <div className="detail-price-block">
        <span className="detail-price tabular">{formatPrice(plot.price)}</span>
        <span className="detail-per-sot tabular">
          {formatPricePerSotka(plot.price, plot.areaSotok)}
        </span>
      </div>

      {/* Interactive Land-id-style Story Launcher */}
      {onOpenStory && insight && (
        <div className="story-launch-box">
          <button
            type="button"
            className="story-launch-main"
            onClick={() => onOpenStory('overview')}
          >
            <span className="story-launch-icon" aria-hidden="true">
              <Compass size={18} strokeWidth={2.1} />
            </span>
            <span className="story-launch-text">
              <strong>
                <Sparkles size={13} strokeWidth={2.3} /> Интерактивный разбор участка
              </strong>
              <span>Пятно дома, застройка, инфраструктура, 3D-рельеф и природа</span>
            </span>
          </button>
          <div className="story-launch-shortcuts">
            <button type="button" onClick={() => onOpenStory('buildable')}>Пятно дома</button>
            <button type="button" onClick={() => onOpenStory('neighborhood')}>
              Застройка ({insight.neighborhood.houses300m})
            </button>
            <button type="button" onClick={() => onOpenStory('schools')}>Инфраструктура</button>
            <button type="button" onClick={() => onOpenStory('terrain')}>Рельеф 3D</button>
            <button type="button" onClick={() => onOpenStory('nature')}>Природа</button>
          </div>
        </div>
      )}

      {/* 2-click Viewing Scheduler (direct edition only) */}
      {!IS_REALTOR_EDITION && (
      <div className="viewing-box">
        <button
          type="button"
          className={`viewing-trigger ${schedulerOpen ? 'is-open' : ''}`}
          onClick={() => setSchedulerOpen((v) => !v)}
        >
          <Calendar size={16} strokeWidth={2.2} />
          <span>Записаться на просмотр в 2 клика</span>
        </button>

        {schedulerOpen && (
          <div className="viewing-body">
            <div className="viewing-group">
              <span className="viewing-label">Когда удобно:</span>
              <div className="viewing-chips">
                {VIEW_DAYS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`viewing-chip ${selectedDay === d ? 'active' : ''}`}
                    onClick={() => setSelectedDay(d)}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="viewing-group">
              <span className="viewing-label">Время дня:</span>
              <div className="viewing-chips">
                {VIEW_TIMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`viewing-chip ${selectedTime === t ? 'active' : ''}`}
                    onClick={() => setSelectedTime(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="viewing-send-row">
              <a
                href={viewingWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qc-btn qc-wa"
                onClick={() =>
                  trackEvent('click_schedule_viewing', {
                    channel: 'whatsapp',
                    plot: plot.id,
                    day: selectedDay,
                    time: selectedTime,
                  })
                }
              >
                WhatsApp
              </a>
              <button
                type="button"
                className="qc-btn qc-max"
                onClick={() =>
                  handleSendViewingMessenger('MAX', siteConfig.maxProfileUrl || siteConfig.maxUrl)
                }
              >
                MAX
              </button>
              <a
                href={viewingTgUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qc-btn qc-tg"
                onClick={() =>
                  trackEvent('click_schedule_viewing', {
                    channel: 'Telegram',
                    plot: plot.id,
                    day: selectedDay,
                    time: selectedTime,
                  })
                }
              >
                Telegram
              </a>
            </div>
          </div>
        )}
      </div>
      )}

      <div className="spec-grid">
        <div className="spec-cell">
          <span className="spec-label">Площадь</span>
          <span className="spec-value tabular">
            {String(plot.areaSotok).replace('.', ',')} сот. ({plot.areaSqm} м²)
          </span>
        </div>
        <div className="spec-cell">
          <span className="spec-label">Габариты</span>
          <span className="spec-value tabular">
            {insight ? insight.dimensions.label : 'ИЖС / дом'}
          </span>
        </div>
        <div className="spec-cell">
          <span className="spec-label">До Казани</span>
          <span className="spec-value tabular">
            {(location.driveTime.match(/^\d+(?:-\d+)?/)?.[0] ?? '20').replace('-', '–')} мин
          </span>
        </div>
      </div>

      <div className="cadastre-line">
        <div>
          <span className="cadastre-label">Кадастровый номер: </span>
          <span className="cadastre-value tabular">{plot.cadastre}</span>
        </div>
        <div className="cadastre-actions">
          <a
            href={getYandexMapsUrl(plot.coords)}
            target="_blank"
            rel="noopener noreferrer"
            className="copy-inline"
            onClick={() => trackEvent('click_yandex_maps', { source: 'plot_card', plot: plot.id })}
          >
            <MapPin size={14} strokeWidth={2} />
            Навигатор
          </a>
          <button
            type="button"
            className="copy-inline"
            onClick={() => {
              trackEvent('copy_cadastre', { plot: plot.id, cadastre: plot.cadastre });
              onCopyText(plot.cadastre, 'Кадастровый номер скопирован');
            }}
          >
            <Copy size={14} strokeWidth={2} />
            Скопировать
          </button>
        </div>
      </div>

      {plot.adjacentNote && (
        <div className="adjacent-banner">{plot.adjacentNote}</div>
      )}

      <div className="detail-section">
        <h4>Об участке</h4>
        <p className="detail-text">{plot.description}</p>
      </div>

      <div className="detail-section">
        <h4>Главные плюсы</h4>
        <ul className="check-list">
          {plot.highlights.map((item) => (
            <li key={item}>
              <Check size={16} strokeWidth={2.2} className="feature-icon" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="detail-section">
        <h4>Коммуникации и подъезд</h4>
        <div className="comm-rows">
          {plot.communications.gas?.trim() ? (
            <div className="comm-row">
              <span>Газ</span>
              <span>{plot.communications.gas}</span>
            </div>
          ) : null}
          <div className="comm-row">
            <span>Электричество</span>
            <span>{plot.communications.electricity}</span>
          </div>
          <div className="comm-row">
            <span>Дорога</span>
            <span>{plot.communications.road}</span>
          </div>
          <div className="comm-row">
            <span>Категория</span>
            <span>{plot.landUse}</span>
          </div>
        </div>
      </div>

      {similarPlots.length > 0 && onSelectPlot && (
        <div className="detail-section">
          <h4>Похожие участки</h4>
          <div className="similar-list">
            {similarPlots.map(({ location: simLoc, plot: simPlot }) => (
              <button
                key={simPlot.id}
                type="button"
                className="similar-card"
                onClick={() => {
                  trackEvent('click_similar_plot', { from: plot.id, to: simPlot.id });
                  onSelectPlot(simPlot);
                }}
              >
                <img
                  src={simPlot.photos[0]?.src || simLoc.coverPhoto}
                  alt={simPlot.title}
                  className="similar-thumb"
                  loading="lazy"
                />
                <div className="similar-body">
                  <div className="similar-title">{simPlot.title}</div>
                  <div className="similar-loc">{simLoc.shortName}</div>
                  <div className="similar-meta tabular">
                    <span className="similar-price">{formatPrice(simPlot.price)}</span>
                    <span className="similar-area">
                      {String(simPlot.areaSotok).replace('.', ',')} сот.
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <DealInfoBlock />

      <div className="detail-section">
        <h4>Документы и условия</h4>
        <ul className="check-list">
          {plot.documents.map((doc) => (
            <li key={doc}>
              <Check size={16} strokeWidth={2.2} className="feature-icon" />
              <span>{doc}</span>
            </li>
          ))}
        </ul>

        {!IS_REALTOR_EDITION ? (
          <div className="docs-cta-box">
            <div className="docs-cta-head">
              <FileText size={16} strokeWidth={2} />
              <span>Пришлём ЕГРН, ГПЗУ и точку навигатора в мессенджер</span>
            </div>
            <div className="docs-cta-actions">
              <a
                href={docsWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qc-btn qc-wa docs-cta-wa"
                onClick={() => trackEvent('click_request_docs', { channel: 'whatsapp', plot: plot.id })}
              >
                <MessageCircle size={15} strokeWidth={2.2} />
                <span>Получить в WhatsApp</span>
              </a>
              <button
                type="button"
                className="qc-btn qc-max docs-cta-max"
                onClick={() => {
                  trackEvent('click_request_docs', { channel: 'max', plot: plot.id });
                  onCopyText(docsInquiryText, 'Запрос документов скопирован — вставьте в MAX');
                  window.open(siteConfig.maxProfileUrl || siteConfig.maxUrl, '_blank', 'noopener,noreferrer');
                }}
              >
                MAX
              </button>
            </div>
          </div>
        ) : (
          <div className="docs-cta-box docs-cta-realtor">
            <button
              type="button"
              className="btn-secondary docs-realtor-copy"
              onClick={handleCopyClientPresentation}
            >
              <Copy size={15} strokeWidth={2} />
              <span>Скопировать текст для клиента</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
