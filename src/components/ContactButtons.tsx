import { Phone } from 'lucide-react';
import {
  SITE_CONFIG,
  buildPlotInquiryText,
  getTelegramUrl,
  getWhatsAppUrl,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { trackEvent } from '../utils/analytics';

interface ContactButtonsProps {
  plot?: PlotItem | null;
  location?: LocationItem | null;
  siteConfig?: SiteConfig;
  onCopyText: (value: string, message: string) => void;
  variant?: 'compact' | 'card' | 'header';
  source: string;
}

export function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.83 2.02.9 2.17.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.36 1.46.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.7.8 1.99.95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
    </svg>
  );
}

function MaxIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.2 2.2C6.8 2.2 2.5 6.4 2.5 11.7c0 2.7.5 5.4 1.3 7.7.4 1.2 1.5 1.9 2.6 1.2 1.4-.9 3.1-1.6 5.8-1.6 5.3 0 9.6-4.1 9.6-9.3 0-4.2-3.5-7.5-9.6-7.5zm0 4.5c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5z"
      />
    </svg>
  );
}

function TelegramIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.2 4.6c.3-.9-.5-1.6-1.4-1.3L3.1 9.7c-.9.3-.9 1.6 0 1.9l4.2 1.4 1.6 5.1c.2.7 1.1.9 1.6.4l2.4-2.3 4.5 3.3c.7.5 1.7.1 1.9-.7L21.2 4.6zM9.2 12.6l8.3-5.2-6.5 6.5-.3 2.9-1.5-4.2z" />
    </svg>
  );
}

export function openMaxMessenger(
  onCopyText: (value: string, message: string) => void,
  source: string,
  plotId?: string,
  config: SiteConfig = SITE_CONFIG
) {
  trackEvent('click_max', { source, plot: plotId ?? 'catalog' });
  const directMaxUrl = config.maxProfileUrl;
  if (directMaxUrl) {
    window.open(directMaxUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  onCopyText(
    `+${config.whatsappPhone}`,
    `Номер ${config.phoneDisplay} скопирован — вставьте в поиске MAX`
  );
  window.open(config.maxUrl, '_blank', 'noopener,noreferrer');
}

export function ContactButtons({
  plot,
  location,
  siteConfig = SITE_CONFIG,
  onCopyText,
  variant = 'compact',
  source,
}: ContactButtonsProps) {
  const waUrl = getWhatsAppUrl(plot ?? undefined, location ?? undefined, siteConfig);
  const tgUrl = getTelegramUrl(plot ?? undefined, location ?? undefined, siteConfig);
  const plotId = plot?.id ?? location?.id ?? 'catalog';

  const handleMaxClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!siteConfig.maxProfileUrl) {
      e.preventDefault();
      openMaxMessenger(onCopyText, source, plotId, siteConfig);
      return;
    }
    trackEvent('click_max', { source, plot: plotId });
    const text = buildPlotInquiryText(plot ?? undefined, location ?? undefined);
    onCopyText(
      text,
      plot
        ? 'Текст про участок и ссылка скопированы — просто вставьте в MAX'
        : 'Сообщение скопировано — просто вставьте в MAX'
    );
  };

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
          <WhatsAppIcon size={17} />
          <span className="hdr-msg-label">WhatsApp</span>
        </a>
        <a
          href={siteConfig.maxProfileUrl || siteConfig.maxUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hdr-msg-btn hdr-msg-max"
          aria-label="Написать в MAX"
          title="Написать в MAX"
          onClick={handleMaxClick}
        >
          <MaxIcon size={17} />
          <span className="hdr-msg-label">MAX</span>
        </a>
        <a
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hdr-msg-btn hdr-msg-tg"
          aria-label="Написать в Telegram"
          title="Написать в Telegram"
          onClick={() => trackEvent('click_telegram', { source, plot: plotId })}
        >
          <TelegramIcon size={16} />
          <span className="hdr-msg-label">Telegram</span>
        </a>
        <a
          href={siteConfig.phoneHref}
          className="header-phone tabular"
          aria-label={`Позвонить ${siteConfig.phoneDisplay}`}
          title={`Позвонить ${siteConfig.phoneDisplay}`}
          onClick={() => trackEvent('click_phone', { source, plot: plotId })}
        >
          <Phone size={15} strokeWidth={2.1} />
          <span>{siteConfig.phoneDisplay}</span>
        </a>
      </div>
    );
  }

  return (
    <div className={`quick-contact quick-contact--${variant}`} aria-label="Способы связи">
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-wa"
        onClick={() => trackEvent('click_whatsapp', { source, plot: plotId })}
      >
        <WhatsAppIcon size={17} />
        <span>WhatsApp</span>
      </a>

      <a
        href={siteConfig.maxProfileUrl || siteConfig.maxUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-max"
        onClick={handleMaxClick}
      >
        <MaxIcon size={17} />
        <span>MAX</span>
      </a>

      <a
        href={tgUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="qc-btn qc-tg"
        onClick={() => trackEvent('click_telegram', { source, plot: plotId })}
      >
        <TelegramIcon size={16} />
        <span>Telegram</span>
      </a>

      {variant === 'card' && (
        <a
          href={siteConfig.phoneHref}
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
