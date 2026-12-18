import { MessageCircle, Phone, Send } from 'lucide-react';
import {
  SITE_CONFIG,
  getWhatsAppUrl,
  type LocationItem,
  type PlotItem,
} from '../data/catalog';
import { trackEvent } from '../utils/analytics';

interface ContactButtonsProps {
  plot?: PlotItem | null;
  location?: LocationItem | null;
  onCopyText: (value: string, message: string) => void;
  variant?: 'compact' | 'card' | 'header';
  source: string;
}

export function openMaxMessenger(
  onCopyText: (value: string, message: string) => void,
  source: string,
  plotId?: string
) {
  trackEvent('click_max', { source, plot: plotId ?? 'catalog' });
  const directMaxUrl = SITE_CONFIG.maxProfileUrl;
  if (directMaxUrl) {
    window.open(directMaxUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  onCopyText(
    '+79375280788',
    'Номер +7 937 528-07-88 скопирован — вставьте в поиске MAX'
  );
  window.open(SITE_CONFIG.maxUrl, '_blank', 'noopener,noreferrer');
}

export function ContactButtons({
  plot,
  location,
  onCopyText,
  variant = 'compact',
  source,
}: ContactButtonsProps) {
  const waUrl = getWhatsAppUrl(plot ?? undefined, location ?? undefined);
  const plotId = plot?.id ?? location?.id ?? 'catalog';

  if (variant === 'header') {
    return (
      <div className="header-messengers" aria-label="Способы связи">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hdr-msg-btn hdr-msg-wa"
          aria-label="Написать в WhatsApp"
          title="Написать в WhatsApp"
          onClick={() => trackEvent('click_whatsapp', { source, plot: plotId })}
        >
          <MessageCircle size={15} strokeWidth={2.1} />
          <span className="hdr-msg-label">WhatsApp</span>
        </a>
        <a
          href={SITE_CONFIG.maxProfileUrl || SITE_CONFIG.maxUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hdr-msg-btn hdr-msg-max"
          aria-label="Написать в MAX"
          title="Написать в MAX"
          onClick={(e) => {
            if (!SITE_CONFIG.maxProfileUrl) {
              e.preventDefault();
              openMaxMessenger(onCopyText, source, plotId);
            } else {
              trackEvent('click_max', { source, plot: plotId });
            }
          }}
        >
          <span className="max-badge-glyph" aria-hidden="true">M</span>
          <span className="hdr-msg-label">MAX</span>
        </a>
        <a
          href={SITE_CONFIG.telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hdr-msg-btn hdr-msg-tg"
          aria-label="Написать в Telegram"
          title="Написать в Telegram"
          onClick={() => trackEvent('click_telegram', { source, plot: plotId })}
        >
          <Send size={14} strokeWidth={2.1} />
          <span className="hdr-msg-label">Telegram</span>
        </a>
        <a
          href={SITE_CONFIG.phoneHref}
          className="header-phone tabular"
          aria-label={`Позвонить ${SITE_CONFIG.phoneDisplay}`}
          title={`Позвонить ${SITE_CONFIG.phoneDisplay}`}
          onClick={() => trackEvent('click_phone', { source, plot: plotId })}
        >
          <Phone size={15} strokeWidth={2.1} />
          <span>{SITE_CONFIG.phoneDisplay}</span>
        </a>
      </div>
    );
  }

  return (
    <div className={`quick-contact quick-contact--${variant}`} aria-label="Написать собственнику">
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-wa"
        onClick={() => trackEvent('click_whatsapp', { source, plot: plotId })}
      >
        <MessageCircle size={15} strokeWidth={2.1} />
        <span>WhatsApp</span>
      </a>

      <a
        href={SITE_CONFIG.maxProfileUrl || SITE_CONFIG.maxUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-max"
        onClick={(e) => {
          if (!SITE_CONFIG.maxProfileUrl) {
            e.preventDefault();
            openMaxMessenger(onCopyText, source, plotId);
          } else {
            trackEvent('click_max', { source, plot: plotId });
          }
        }}
      >
        <span className="max-badge-glyph" aria-hidden="true">M</span>
        <span>MAX</span>
      </a>

      <a
        href={SITE_CONFIG.telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-tg"
        onClick={() => trackEvent('click_telegram', { source, plot: plotId })}
      >
        <Send size={14} strokeWidth={2.1} />
        <span>Telegram</span>
      </a>

      {variant === 'card' && (
        <a
          href={SITE_CONFIG.phoneHref}
          className="qc-btn qc-phone"
          onClick={() => trackEvent('click_phone', { source, plot: plotId })}
        >
          <Phone size={14} strokeWidth={2.1} />
          <span>Позвонить</span>
        </a>
      )}
    </div>
  );
}
