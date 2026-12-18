import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { SiteConfig } from '../data/catalog';

interface LegalModalProps {
  siteConfig: SiteConfig;
  onClose: () => void;
}

export function LegalModal({ siteConfig, onClose }: LegalModalProps) {
  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Правовая информация и политика конфиденциальности"
      onClick={onClose}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Правовая информация</h2>
            <p className="modal-sub">Условия использования сайта и политика конфиденциальности</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="legal-body">
          <h3>1. Не является публичной офертой</h3>
          <p>
            Вся информация о земельных участках, ценах, площадях, коммуникациях, маршрутах проезда,
            границах на карте и визуализации (включая 3D-макет дома и схему хода солнца) носит
            исключительно справочный характер и ни при каких условиях не является публичной офертой,
            определяемой положениями ст. 437 Гражданского кодекса РФ. Актуальную стоимость, наличие
            участков и условия сделки уточняйте по телефону или в мессенджерах.
          </p>

          <h3>2. Персональные данные (152-ФЗ)</h3>
          <p>
            Настоящий сайт не содержит форм регистрации, оплаты или сбора персональных данных и не
            хранит базы данных посетителей. При переходе по кнопкам связи (телефон, WhatsApp, MAX,
            Telegram) обмен сообщениями происходит напрямую между посетителем и собственником через
            выбранный сервис связи.
          </p>

          <h3>3. Файлы cookie и Яндекс Метрика</h3>
          <p>
            Для анализа посещаемости и улучшения удобства сайта используется сервис веб-аналитики
            «Яндекс Метрика» (ООО «ЯНДЕКС»). Сервис может использовать файлы cookie для сбора
            обезличенных технических сведений (тип устройства, просмотры разделов, нажатия кнопок).
            Избранные участки сохраняются только локально в памяти вашего браузера. Вы можете
            ограничить или отключить использование cookie в настройках своего браузера.
          </p>

          <h3>4. Контакты владельца сайта</h3>
          <p>
            Прямая продажа земельных участков в Казани и пригороде. Телефон для связи:{' '}
            <a href={siteConfig.phoneHref} className="legal-link tabular">
              {siteConfig.phoneDisplay}
            </a>
            .
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
