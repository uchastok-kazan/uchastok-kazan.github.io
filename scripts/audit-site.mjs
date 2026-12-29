import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const errors = [];
const fail = (msg) => errors.push(msg);

// 1. Load catalog-data.json
const catalogPath = path.join(root, 'public', 'catalog-data.json');
const catalogRaw = fs.readFileSync(catalogPath, 'utf-8');
const catalog = JSON.parse(catalogRaw);

// 2. Global forbidden text checks across catalog + index.html + src
const filesToScan = [
  path.join(root, 'index.html'),
  path.join(root, 'vite.config.ts'),
  catalogPath,
];

function walkSrc(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full);
    else if (/\.(ts|tsx|css)$/.test(entry.name)) filesToScan.push(full);
  }
}
walkSrc(path.join(root, 'src'));

for (const fp of filesToScan) {
  const rel = path.relative(root, fp);
  const txt = fs.readFileSync(fp, 'utf-8');
  if (/ипотек/i.test(txt)) {
    fail(`[ЗАПРЕТ ИПОТЕКИ] Найдено упоминание ипотеки в ${rel}`);
  }
  if (/28\s+участк/i.test(txt)) {
    fail(`[ЗАПРЕТ «28 УЧАСТКОВ»] Найдено «28 участков» в ${rel}`);
  }
  if (/arcgisonline\.com/i.test(txt)) {
    fail(`[РУССКАЯ КАРТА] Найден старый англоязычный Esri-тайл в ${rel}`);
  }
  if (/прям(ая|ой|ую)\s+продаж/i.test(txt)) {
    fail(`[ЗАПРЕТ «ПРЯМАЯ ПРОДАЖА»] Найдено «прямая продажа» в ${rel} (убрать, оставить «Без подряда и комиссии»)`);
  }
  if (/от\s+собственник/i.test(txt)) {
    fail(`[ЗАПРЕТ «ОТ СОБСТВЕННИКА»] Найдено «от собственника» в ${rel} (участки в работе совместно с Расихом)`);
  }
}

// 3. Forbidden phrases in catalog-data.json (from owner's review log)
const forbiddenCatalogPhrases = [
  ['газ в посёлке', 'Писать «Газ проходит перед участком»'],
  ['газ проведён по посёлку', 'Писать «Газ проходит перед участком»'],
  ['электричество рядом', 'Писать «Электричество проходит перед участком» или «Электрический счётчик установлен»'],
  ['грунтовый подъезд', 'Не писать «грунтовый подъезд»'],
  ['в соседних сёлах', 'Писать «в соседних посёлках»'],
  ['самая доступная цена', 'Писать «Доступная цена»'],
  ['зона ж1', 'Не писать технический термин «зона Ж1»'],
  ['кладбищ', 'Не упоминать кладбище'],
  ['магнит в шигалях', 'Не упоминать «Магнит в Шигалях»'],
  ['озёрная школа', 'Не упоминать «Озёрная школа»'],
  ['забор от соседа', 'Писать «С одной стороны уже установлен забор»'],
];

const catalogLower = catalogRaw.toLowerCase();
for (const [phrase, hint] of forbiddenCatalogPhrases) {
  if (catalogLower.includes(phrase)) {
    fail(`[ЖУРНАЛ ЗАМЕЧАНИЙ] Запрещённая фраза «${phrase}» в catalog-data.json (${hint})`);
  }
}

// 4. Location-specific and photo-order rules
const avitoCoverLocks = {
  'obuhovo-4284': './photos/obuhovo/01-street.jpg',
  'torfyanaya-373': './photos/torfyanaya/01-road-view.jpg',
  'bernovye-1589': './photos/bernovye-kovali/02-houses.jpg',
  'lesnoe-1291': './photos/gdrive/lo_1291_02.jpg',
  'lesnoe-876': './photos/gdrive/lo_876_06.jpg',
};

for (const loc of catalog.locations) {
  if (loc.id === 'vysokaya-gora') {
    const locSummary = `${loc.tagline ?? ''} ${loc.summary ?? ''}`.toLowerCase();
    if (/грунтовк/i.test(locSummary)) {
      fail(`[ВЫСОКАЯ ГОРА] Упоминание грунтовки в сводке локации`);
    }
    if (/\bгаз/i.test(locSummary)) {
      fail(`[ВЫСОКАЯ ГОРА] Упоминание газа в сводке локации`);
    }
  }

  for (const plot of loc.plots) {
    // Check missing or duplicate photos
    const seen = new Set();
    for (const ph of plot.photos ?? []) {
      if (seen.has(ph.src)) {
        fail(`[ДУБЛЬ ФОТО] Повтор фото ${ph.src} в участке ${plot.id}`);
      }
      seen.add(ph.src);
      const diskPath = path.join(root, 'public', ph.src.replace(/^\.\//, ''));
      if (!fs.existsSync(diskPath)) {
        fail(`[БИТОЕ ФОТО] Файл не найден: ${ph.src} (участок ${plot.id})`);
      }
    }

    // Check Avito #1 cover lock
    if (avitoCoverLocks[plot.id]) {
      const actualFirst = plot.photos?.[0]?.src;
      if (actualFirst !== avitoCoverLocks[plot.id]) {
        fail(
          `[ПОРЯДОК ФОТО АВИТО] У ${plot.id} первое фото «${actualFirst}», должно быть «${avitoCoverLocks[plot.id]}» (как на Авито)`
        );
      }
    }

    // Check rounded site prices rule (29.12.2026): never end with 90 000 ₽ (round up +10 000 ₽)
    if (plot.price % 100_000 === 90_000) {
      fail(
        `[ОКРУГЛЕНИЕ ЦЕНЫ] У ${plot.id} цена ${plot.price} ₽ оканчивается на 90 000 ₽ — округлить вверх на 10 000 ₽`
      );
    }

    // Vysokaya Gora strict checks
    if (loc.id === 'vysokaya-gora') {
      const noRoadBlob = `${plot.title} ${plot.description} ${(plot.highlights ?? []).join(' ')} ${plot.communications?.gas ?? ''} ${plot.communications?.electricity ?? ''} ${plot.communications?.water ?? ''}`.toLowerCase();
      if (/грунтовк/i.test(noRoadBlob)) {
        fail(`[ВЫСОКАЯ ГОРА] Грунтовка упомянута вне блока communications.road у ${plot.id}`);
      }
      if (/\bгаз(?!он)/i.test(`${noRoadBlob} ${plot.communications?.road ?? ''}`)) {
        fail(`[ВЫСОКАЯ ГОРА] Упоминание газа у ${plot.id}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('\n❌ АУДИТ ПЕРЕД СБОРКОЙ НЕ ПРОЙДЕН (' + errors.length + ' ошибок):');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
} else {
  console.log('✅ Аудит по журналу замечаний владельца пройден (0 нарушений).');
}
