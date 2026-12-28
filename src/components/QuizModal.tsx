import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Copy, MapPin, Sparkles, X } from 'lucide-react';
import { IS_REALTOR_EDITION } from '../edition';
import {
  formatPrice,
  formatPricePerSotka,
  type LocationItem,
  type PlotItem,
  type SiteConfig,
} from '../data/catalog';
import { trackEvent } from '../utils/analytics';

interface QuizModalProps {
  locations: LocationItem[];
  siteConfig: SiteConfig;
  onClose: () => void;
  onSelectPlot: (plot: PlotItem) => void;
  onCopyText: (value: string, message: string) => void;
}

type BudgetPick = 'under-1m' | '1m-2m' | '2m-3m' | 'any';
type AreaPick = '4-6' | '7-8' | '9plus' | 'any';
type VibePick = 'city' | 'forest' | 'village' | 'best-price';

export function QuizModal({ locations, siteConfig, onClose, onSelectPlot, onCopyText }: QuizModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [budget, setBudget] = useState<BudgetPick>('any');
  const [area, setArea] = useState<AreaPick>('any');
  const [vibe, setVibe] = useState<VibePick>('best-price');

  const minPriceK = useMemo(() => {
    const prices = locations.flatMap((l) => l.plots.map((p) => p.price));
    return prices.length ? Math.round(Math.min(...prices) / 1000) : 700;
  }, [locations]);

  const matches = useMemo(() => {
    const all = locations.flatMap((loc) => loc.plots.map((plot) => ({ loc, plot })));

    // Strictly respect selected area range so e.g. "9–10+ соток" never leaks 6-sotka plots
    const areaFiltered =
      area === '4-6'
        ? all.filter(({ plot }) => plot.areaSotok <= 6.5)
        : area === '7-8'
          ? all.filter(({ plot }) => plot.areaSotok >= 6.6 && plot.areaSotok <= 8.8)
          : area === '9plus'
            ? all.filter(({ plot }) => plot.areaSotok >= 8.9)
            : all;
    const pool = areaFiltered.length > 0 ? areaFiltered : all;

    const scored = pool.map(({ loc, plot }) => {
      let score = 0;

      // Budget fit
      if (budget === 'under-1m') score += plot.price <= 1_050_000 ? 40 : plot.price <= 1_300_000 ? 18 : -15;
      else if (budget === '1m-2m') score += plot.price >= 950_000 && plot.price <= 2_100_000 ? 40 : 5;
      else if (budget === '2m-3m') score += plot.price >= 1_900_000 ? 40 : 10;
      else score += 15;

      // Area fit (guaranteed within pool when specific range picked)
      if (area !== 'any') score += 30;
      else score += 10;

      // Priority / vibe fit
      if (vibe === 'city') {
        score += loc.id === 'borisoglebskoe' ? 45 : loc.id === 'bernovye-kovali' ? 15 : 0;
      } else if (vibe === 'forest') {
        if (loc.id === 'vysokaya-gora' || loc.id === 'lesnoe-ozero') {
          score += 38;
          const forestText = `${plot.title} ${plot.highlights.join(' ')} ${plot.description}`.toLowerCase();
          if (forestText.includes('лес')) score += 2;
        } else {
          score += 5;
        }
      } else if (vibe === 'village') {
        score += loc.id === 'bernovye-kovali' || loc.id === 'obuhovo' || loc.id === 'vysokaya-gora' ? 38 : 10;
      } else if (vibe === 'best-price') {
        score += Math.max(0, 35 - Math.round(plot.price / 100_000));
      }

      return { loc, plot, score };
    });

    scored.sort((a, b) => b.score - a.score || a.plot.price - b.plot.price);

    // Diversify results across top-scoring locations so one large settlement (e.g. 19 plots)
    // doesn't crowd out equally matching locations (like Vysokaya Gora or Obukhovo).
    const maxScore = scored[0]?.score ?? 0;
    const byLoc = new Map<string, typeof scored>();
    for (const item of scored) {
      if (item.score < maxScore - 6) continue;
      const arr = byLoc.get(item.loc.id) ?? [];
      arr.push(item);
      byLoc.set(item.loc.id, arr);
    }

    const picked: typeof scored = [];
    const pickedIds = new Set<string>();
    const locQueues = Array.from(byLoc.values());
    let round = 0;
    while (picked.length < 4 && locQueues.some((q) => round < q.length)) {
      for (const q of locQueues) {
        if (picked.length >= 4) break;
        const item = q[round];
        if (item && !pickedIds.has(item.plot.id)) {
          picked.push(item);
          pickedIds.add(item.plot.id);
        }
      }
      round += 1;
    }

    for (const item of scored) {
      if (picked.length >= 4) break;
      if (!pickedIds.has(item.plot.id)) {
        picked.push(item);
        pickedIds.add(item.plot.id);
      }
    }

    return picked;
  }, [locations, budget, area, vibe]);

  const buildQuizText = () => {
    const list = matches
      .slice(0, 3)
      .map(
        ({ loc, plot }) =>
          `- ${loc.shortName}, ${plot.title} (${String(plot.areaSotok).replace('.', ',')} сот., ${formatPrice(plot.price)})`
      )
      .join('\n');
    return `Здравствуйте! Подобрал участки на сайте:\n${list}\nРасскажите подробнее об этих вариантах.`;
  };

  const sendQuizWa = () => {
    if (IS_REALTOR_EDITION) return '';
    trackEvent('quiz_send_whatsapp', { budget, area, vibe });
    return `https://wa.me/${siteConfig.whatsappPhone}?text=${encodeURIComponent(buildQuizText())}`;
  };

  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Подбор участка" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="quiz-eyebrow">
              <Sparkles size={13} />
              {step < 4 ? `Шаг ${step} из 3` : 'Готовая подборка'}
            </span>
            <h2 className="modal-title">
              {step === 1 && 'Какой бюджет рассматриваете?'}
              {step === 2 && 'Сколько соток нужно?'}
              {step === 3 && 'Что для вас важнее всего?'}
              {step === 4 && 'Лучшие варианты под ваш запрос'}
            </h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="quiz-progress">
          <div className="quiz-progress-bar" style={{ width: `${(step / 4) * 100}%` }} />
        </div>

        {step === 1 && (
          <div className="quiz-options">
            {[
              { id: 'under-1m' as const, title: 'До 1 млн ₽', sub: `Доступные участки ИЖС от ${minPriceK} тыс. ₽` },
              { id: '1m-2m' as const, title: '1 – 2 млн ₽', sub: 'Большие участки у леса и Берновые Ковали' },
              { id: '2m-3m' as const, title: '2 – 3 млн ₽', sub: 'Черта Казани, Обухово, Высокая Гора' },
              { id: 'any' as const, title: 'Любой бюджет', sub: 'Покажите лучшие предложения' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="quiz-tile"
                onClick={() => {
                  setBudget(opt.id);
                  setStep(2);
                }}
              >
                <strong>{opt.title}</strong>
                <span>{opt.sub}</span>
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="quiz-options">
            {[
              { id: '4-6' as const, title: '4 – 6 соток', sub: 'Компактный участок под уютный дом' },
              { id: '7-8' as const, title: '7 – 8 соток', sub: 'Дом + парковка + зона отдыха' },
              { id: '9plus' as const, title: '9 – 10+ соток', sub: 'Просторный участок под дом, баню и сад' },
              { id: 'any' as const, title: 'Не принципиально', sub: 'Рассмотрю разные площади' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="quiz-tile"
                onClick={() => {
                  setArea(opt.id);
                  setStep(3);
                }}
              >
                <strong>{opt.title}</strong>
                <span>{opt.sub}</span>
              </button>
            ))}
            <button type="button" className="quiz-back" onClick={() => setStep(1)}>
              <ArrowLeft size={15} /> Назад
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="quiz-options">
            {[
              { id: 'city' as const, title: 'Городская прописка Казани', sub: 'Пос. Борисоглебское, автобус № 42' },
              { id: 'forest' as const, title: 'Рядом лес и природа', sub: 'КП Лесное Озеро и Высокая Гора у леса' },
              { id: 'village' as const, title: 'Асфальт и жилой посёлок', sub: 'Берновые Ковали, Обухово, Высокая Гора' },
              { id: 'best-price' as const, title: 'Максимально выгодная цена', sub: 'Лучшие варианты по цене за сотку' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="quiz-tile"
                onClick={() => {
                  setVibe(opt.id);
                  setStep(4);
                  trackEvent('quiz_complete', { budget, area, vibe: opt.id });
                }}
              >
                <strong>{opt.title}</strong>
                <span>{opt.sub}</span>
              </button>
            ))}
            <button type="button" className="quiz-back" onClick={() => setStep(2)}>
              <ArrowLeft size={15} /> Назад
            </button>
          </div>
        )}

        {step === 4 && (
          <div className="quiz-results">
            <div className="quiz-result-list">
              {matches.map(({ loc, plot }) => (
                <button
                  key={plot.id}
                  type="button"
                  className="quiz-res-card"
                  onClick={() => {
                    onSelectPlot(plot);
                    onClose();
                  }}
                >
                  <img src={plot.photos[0]?.src || loc.coverPhoto} alt={plot.title} className="quiz-res-thumb" />
                  <div className="quiz-res-body">
                    <span className="quiz-res-loc">{loc.shortName}</span>
                    <strong>{plot.title}</strong>
                    <div className="quiz-res-meta tabular">
                      <span>{formatPrice(plot.price)}</span>
                      <span>· {String(plot.areaSotok).replace('.', ',')} сот.</span>
                      <span>· {formatPricePerSotka(plot.price, plot.areaSotok)}</span>
                    </div>
                  </div>
                  <span className="quiz-res-go">
                    <MapPin size={15} />
                  </span>
                </button>
              ))}
            </div>

            <div className="quiz-res-footer">
              <button type="button" className="quiz-back" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Подобрать заново
              </button>
              {IS_REALTOR_EDITION ? (
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => {
                    trackEvent('quiz_copy_list', { budget, area, vibe });
                    onCopyText(buildQuizText(), 'Подборка участков скопирована');
                  }}
                >
                  <Copy size={14} strokeWidth={2} />
                  Скопировать подборку
                </button>
              ) : (
                <a
                  href={sendQuizWa()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="qc-btn qc-wa"
                >
                  Получить подборку в WhatsApp
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
