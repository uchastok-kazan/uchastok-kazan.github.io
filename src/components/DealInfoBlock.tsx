import { useState } from 'react';
import { ChevronDown, ChevronUp, FileCheck2, HelpCircle } from 'lucide-react';
import { IS_REALTOR_EDITION } from '../edition';

const DEAL_STEPS = [
  {
    num: '1',
    title: 'Проверка документов',
    text: 'Выписка ЕГРН, ГПЗУ и уведомление о соответствии — можно проверить заранее по кадастровому номеру.',
  },
  {
    num: '2',
    title: 'Просмотр на месте',
    text: 'Показываем границы участка, подъездные пути, коммуникации и инфраструктуру посёлка.',
  },
  {
    num: '3',
    title: 'Договор купли-продажи',
    text: 'Подписываем прозрачный договор без скрытых условий и обязательного подряда на строительство.',
  },
  {
    num: '4',
    title: 'Регистрация в Росреестре',
    text: 'Оформление перехода права собственности через МФЦ или электронную регистрацию.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Есть ли обязательный подряд на строительство?',
    a: 'Нет. Вы можете строиться своими силами, с любым подрядчиком и в любые удобные сроки.',
  },
  {
    q: 'Границы участков отмежёваны?',
    a: 'Да, все участки стоят на кадастровом учёте с уточнёнными границами (координаты видны прямо на карте каталога).',
  },
  {
    q: 'Можно ли прописаться в доме после постройки?',
    a: 'Да, категория земель — земли населённых пунктов, вид разрешённого использования — ИЖС, с возможностью постоянной регистрации.',
  },
  {
    q: 'Как подключаются электричество и газ?',
    a: 'Коммуникации проходят вдоль границ участков (точные данные указаны в карточке каждого участка). Подключение оформляется по стандартным заявкам в сетевую и газовую службы.',
  },
  ...(!IS_REALTOR_EDITION
    ? [
        {
          q: 'Есть ли комиссия при покупке?',
          a: 'Нет, продажа напрямую без комиссий и переплат.',
        },
      ]
    : []),
];

export function DealInfoBlock() {
  const [stepsOpen, setStepsOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);

  return (
    <div className="deal-info-stack">
      <div className="accordion-card">
        <button
          type="button"
          className="accordion-trigger"
          aria-expanded={stepsOpen}
          onClick={() => setStepsOpen((v) => !v)}
        >
          <span className="accordion-title">
            <FileCheck2 size={16} strokeWidth={2} />
            Как проходит сделка (4 шага)
          </span>
          {stepsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {stepsOpen && (
          <div className="accordion-body">
            <ol className="deal-steps-list">
              {DEAL_STEPS.map((st) => (
                <li key={st.num} className="deal-step-item">
                  <span className="deal-step-num">{st.num}</span>
                  <div>
                    <div className="deal-step-title">{st.title}</div>
                    <div className="deal-step-text">{st.text}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="accordion-card">
        <button
          type="button"
          className="accordion-trigger"
          aria-expanded={faqOpen}
          onClick={() => setFaqOpen((v) => !v)}
        >
          <span className="accordion-title">
            <HelpCircle size={16} strokeWidth={2} />
            Частые вопросы
          </span>
          {faqOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {faqOpen && (
          <div className="accordion-body">
            <div className="faq-list">
              {FAQ_ITEMS.map((item) => (
                <div key={item.q} className="faq-item">
                  <div className="faq-q">{item.q}</div>
                  <div className="faq-a">{item.a}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
