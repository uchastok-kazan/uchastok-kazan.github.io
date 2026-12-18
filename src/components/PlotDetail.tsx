import { ArrowLeft, Check, Copy, Share2 } from 'lucide-react';
import {
  formatPrice,
  formatPricePerSotka,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { trackEvent } from '../utils/analytics';
import { ContactButtons } from './ContactButtons';
import { PhotoGallery } from './PhotoGallery';

interface PlotDetailProps {
  location: LocationItem;
  plot: PlotItem;
  siteConfig?: SiteConfig;
  onBack: () => void;
  onCopyText: (value: string, message: string) => void;
}

export function PlotDetail({ location, plot, siteConfig, onBack, onCopyText }: PlotDetailProps) {
  const handleShare = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/plot/${plot.id}`;
    trackEvent('click_share', { plot: plot.id });
    onCopyText(shareUrl, 'Ссылка на участок скопирована');
  };

  return (
    <div>
      <div className="back-bar">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={2} />
          {location.plots.length > 1 ? `Все участки: ${location.shortName}` : 'Все локации'}
        </button>

        <button type="button" className="icon-action-btn" onClick={handleShare}>
          <Share2 size={14} strokeWidth={2} />
          Поделиться
        </button>
      </div>

      <div className="plot-top-contact">
        <ContactButtons
          plot={plot}
          location={location}
          siteConfig={siteConfig}
          onCopyText={onCopyText}
          variant="compact"
          source="plot_top"
        />
      </div>

      <PhotoGallery
        photos={plot.photos}
        statusLabel={plot.statusNote}
        statusKey={plot.status}
      />

      <h2 className="detail-title">
        {location.name}, {plot.title}
      </h2>
      <p className="detail-address">{plot.address}</p>

      <div className="detail-price-block">
        <span className="detail-price tabular">{formatPrice(plot.price)}</span>
        <span className="detail-per-sot tabular">
          {formatPricePerSotka(plot.price, plot.areaSotok)}
        </span>
      </div>

      <div className="spec-grid">
        <div className="spec-cell">
          <span className="spec-label">Площадь</span>
          <span className="spec-value tabular">
            {String(plot.areaSotok).replace('.', ',')} сот. ({plot.areaSqm} м²)
          </span>
        </div>
        <div className="spec-cell">
          <span className="spec-label">Назначение</span>
          <span className="spec-value">ИЖС / дом</span>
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
          <div className="comm-row">
            <span>Газ</span>
            <span>{plot.communications.gas}</span>
          </div>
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
      </div>

      <div className="detail-section detail-contact-box">
        <h4>Задать вопрос или записаться на просмотр</h4>
        <ContactButtons
          plot={plot}
          location={location}
          siteConfig={siteConfig}
          onCopyText={onCopyText}
          variant="card"
          source="plot_bottom"
        />
      </div>
    </div>
  );
}
