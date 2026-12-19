import { createPortal } from 'react-dom';
import { Copy, MapPin, Trash2, X } from 'lucide-react';
import { IS_REALTOR_EDITION } from '../edition';
import {
  buildTelegramUrlWithText,
  formatPrice,
  formatPricePerSotka,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { trackEvent } from '../utils/analytics';

interface CompareModalProps {
  items: Array<{ loc: LocationItem; plot: PlotItem }>;
  siteConfig: SiteConfig;
  onClose: () => void;
  onRemove: (plotId: string) => void;
  onSelectPlot: (plot: PlotItem) => void;
  onCopyText: (value: string, message: string) => void;
}

export function CompareModal({
  items,
  siteConfig,
  onClose,
  onRemove,
  onSelectPlot,
  onCopyText,
}: CompareModalProps) {
  const buildMessage = () => {
    const lines = items.map(
      ({ loc, plot }, i) =>
        `${i + 1}) ${loc.shortName}, ${plot.title} — ${String(plot.areaSotok).replace('.', ',')} сот., ${formatPrice(plot.price)} (кадастр ${plot.cadastre})`
    );
    return `Здравствуйте! Сравнил участки на сайте, интересуют эти варианты:\n${lines.join('\n')}\nПодскажите, когда можно посмотреть?`;
  };

  const waHref = IS_REALTOR_EDITION
    ? ''
    : `https://wa.me/${siteConfig.whatsappPhone}?text=${encodeURIComponent(buildMessage())}`;
  const tgHref = buildTelegramUrlWithText(siteConfig.telegramUrl, buildMessage());

  const handleMessengerCopy = (name: string, url: string) => {
    trackEvent('click_compare_send', { channel: name, count: items.length });
    onCopyText(buildMessage(), `Список участков скопирован — вставьте в ${name}`);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Сравнение участков" onClick={onClose}>
      <div className="modal-sheet modal-sheet--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Избранное и сравнение ({items.length})</h2>
            <p className="modal-sub">Сравните ключевые параметры бок о бок</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="modal-empty">
            Отметьте сердечком понравившиеся участки — они появятся здесь для удобного сравнения.
          </div>
        ) : (
          <>
            <div className="cmp-scroll">
              <div className="cmp-grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(176px, 1fr))` }}>
                {items.map(({ loc, plot }) => (
                  <div key={plot.id} className="cmp-col">
                    <div className="cmp-card-top">
                      <img src={plot.photos[0]?.src || loc.coverPhoto} alt={plot.title} className="cmp-photo" />
                      <button
                        type="button"
                        className="cmp-rm"
                        aria-label="Убрать из сравнения"
                        onClick={() => onRemove(plot.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="cmp-loc">{loc.shortName}</div>
                    <div className="cmp-title">{plot.title}</div>
                    <div className="cmp-price tabular">{formatPrice(plot.price)}</div>
                    <div className="cmp-per tabular">{formatPricePerSotka(plot.price, plot.areaSotok)}</div>

                    <div className="cmp-rows">
                      <div className="cmp-row">
                        <span>Площадь</span>
                        <strong className="tabular">{String(plot.areaSotok).replace('.', ',')} сот.</strong>
                      </div>
                      <div className="cmp-row">
                        <span>До Казани</span>
                        <strong>{loc.driveTime.replace(/\s*от Казани|\s*до Казани/i, '')}</strong>
                      </div>
                      {plot.communications.gas?.trim() ? (
                        <div className="cmp-row">
                          <span>Газ</span>
                          <strong>{plot.communications.gas}</strong>
                        </div>
                      ) : null}
                      <div className="cmp-row">
                        <span>Свет</span>
                        <strong>{plot.communications.electricity}</strong>
                      </div>
                      <div className="cmp-row">
                        <span>Дорога</span>
                        <strong>{plot.communications.road}</strong>
                      </div>
                      <div className="cmp-row">
                        <span>Кадастр</span>
                        <strong className="tabular">{plot.cadastre}</strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="cmp-open-btn"
                      onClick={() => {
                        onSelectPlot(plot);
                        onClose();
                      }}
                    >
                      <MapPin size={14} />
                      Показать на карте
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="modal-footer">
              {IS_REALTOR_EDITION ? (
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  style={{ gridColumn: '1 / -1', width: '100%', justifyContent: 'center' }}
                  onClick={() => {
                    trackEvent('click_compare_copy', { count: items.length });
                    onCopyText(buildMessage(), 'Подборка участков скопирована');
                  }}
                >
                  <Copy size={15} strokeWidth={2} />
                  Скопировать подборку
                </button>
              ) : (
                <>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="qc-btn qc-wa"
                    onClick={() => trackEvent('click_compare_send', { channel: 'whatsapp', count: items.length })}
                  >
                    Отправить в WhatsApp
                  </a>
                  <button
                    type="button"
                    className="qc-btn qc-max"
                    onClick={() => handleMessengerCopy('MAX', siteConfig.maxProfileUrl || siteConfig.maxUrl)}
                  >
                    MAX
                  </button>
                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="qc-btn qc-tg"
                    onClick={() => trackEvent('click_compare_send', { channel: 'Telegram', count: items.length })}
                  >
                    Telegram
                  </a>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
