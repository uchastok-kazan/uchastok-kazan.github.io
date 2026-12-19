import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IS_REALTOR_EDITION } from '../edition';

interface LegalModalProps {
  onClose: () => void;
}

export function LegalModal({ onClose }: LegalModalProps) {
  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Правовая информация"
      onClick={onClose}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="modal-title">Правовая информация</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="legal-body">
          <h3>1. Не является публичной офертой</h3>
          <p>
            Цены, описания и схемы на сайте носят справочный характер и не являются публичной
            офертой (ст. 437 ГК РФ). Актуальные условия и наличие уточняйте при обращении.
          </p>

          <h3>2. Персональные данные (152-ФЗ)</h3>
          <p>
            {IS_REALTOR_EDITION
              ? 'Сайт не содержит форм сбора и баз хранения персональных данных.'
              : 'Сайт не содержит форм сбора и баз хранения персональных данных. Связь осуществляется напрямую по телефону или в мессенджерах по инициативе посетителя.'}
          </p>

          <h3>3. Веб-аналитика</h3>
          <p>На сайте используется сервис веб-аналитики «Яндекс Метрика».</p>
        </div>
      </div>
    </div>,
    document.body
  );
}
