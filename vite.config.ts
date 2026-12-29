import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REALTOR_MARKUP_RUB = 100_000;
const REALTOR_YM_COUNTER_ID = 115207261;

interface RawCatalog {
  siteConfig: Record<string, unknown>;
  locations: Array<{
    plots: Array<{
      price: number;
      hidden?: boolean;
      documents?: string[];
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  }>;
}

function cleanRealtorDocumentLine(line: string): string {
  const exactMap: Record<string, string> = {
    'Без подряда и комиссии': 'Без обязательного подряда',
    'Без комиссии, готов к сделке': 'Без обременений, готов к сделке',
    'Без обязательного подряда и посредников': 'Без обязательного подряда',
  };
  return exactMap[line] ?? line;
}

function transformCatalogForRealtor(raw: RawCatalog): RawCatalog {
  const cloned: RawCatalog = JSON.parse(JSON.stringify(raw));
  cloned.siteConfig = {
    ...cloned.siteConfig,
    subtitle: 'Каталог участков ИЖС с документами',
    phoneDisplay: '',
    phoneHref: '',
    whatsappPhone: '',
    telegramUrl: '',
    maxUrl: '',
    maxProfileUrl: '',
    ymCounterId: REALTOR_YM_COUNTER_ID,
  };

  for (const loc of cloned.locations) {
    for (const plot of loc.plots) {
      plot.price = Number(plot.price) + REALTOR_MARKUP_RUB;
      if (Array.isArray(plot.documents)) {
        plot.documents = plot.documents.map(cleanRealtorDocumentLine);
      }
    }
  }
  return cloned;
}

function createRealtorPlugins(outDir: string, publicUrl: string): Plugin[] {
  const catalogJsonPath = path.resolve(__dirname, 'public/catalog-data.json');
  const normalizedCatalog = catalogJsonPath.replace(/\\/g, '/').toLowerCase();
  const baseUrl = publicUrl.endsWith('/') ? publicUrl : `${publicUrl}/`;

  return [
    {
      name: 'realtor-white-label-pre',
      enforce: 'pre',
      load(id) {
        const cleanId = id.split('?')[0].replace(/\\/g, '/').toLowerCase();
        if (cleanId === normalizedCatalog) {
          const raw = JSON.parse(fs.readFileSync(catalogJsonPath, 'utf-8')) as RawCatalog;
          const transformed = transformCatalogForRealtor(raw);
          return JSON.stringify(transformed);
        }
        return null;
      },
      transformIndexHtml(html) {
        const raw = JSON.parse(fs.readFileSync(catalogJsonPath, 'utf-8')) as RawCatalog;
        const transformed = transformCatalogForRealtor(raw);
        const visiblePlots = transformed.locations.flatMap((l) => l.plots.filter((p) => !p.hidden));
        const minPriceK = Math.round(Math.min(...visiblePlots.map((p) => p.price)) / 1000);

        return html
          .replaceAll('115191720', String(REALTOR_YM_COUNTER_ID))
          .replace(
            /<meta name="description"[^>]*>/,
            `<meta name="description" content="Интерактивная карта земельных участков ИЖС в Казани и пригороде: реальные границы, кадастровые номера, фото и документы ГПЗУ." />`
          )
          .replace(
            /<meta property="og:url"[^>]*>/,
            `<meta property="og:url" content="${baseUrl}" />`
          )
          .replace(
            /<meta property="og:title"[^>]*>/,
            `<meta property="og:title" content="Ваш участок в Казани — участки ИЖС от ${minPriceK} тыс. ₽" />`
          )
          .replace(
            /<meta property="og:description"[^>]*>/,
            `<meta property="og:description" content="Интерактивная карта 5 локаций вокруг Казани: Берновые Ковали, Обухово, Борисоглебское, Высокая Гора, КП Лесное Озеро. Реальные границы, фото и документы." />`
          )
          .replace(
            /<meta property="og:image"[^>]*>/,
            `<meta property="og:image" content="${baseUrl}og-cover-realtor.jpg?v=2" />`
          )
          .replace(
            /<meta name="twitter:title"[^>]*>/,
            `<meta name="twitter:title" content="Ваш участок в Казани — участки ИЖС от ${minPriceK} тыс. ₽" />`
          )
          .replace(
            /<meta name="twitter:description"[^>]*>/,
            `<meta name="twitter:description" content="Интерактивная карта 5 локаций вокруг Казани. Реальные границы, фото и ГПЗУ." />`
          )
          .replace(
            /<meta name="twitter:image"[^>]*>/,
            `<meta name="twitter:image" content="${baseUrl}og-cover-realtor.jpg?v=2" />`
          );
      },
    },
    {
      name: 'realtor-white-label-post',
      enforce: 'post',
      closeBundle() {
        const outPath = path.resolve(__dirname, outDir);
        fs.mkdirSync(outPath, { recursive: true });
        const raw = JSON.parse(fs.readFileSync(catalogJsonPath, 'utf-8')) as RawCatalog;
        const transformed = transformCatalogForRealtor(raw);
        fs.writeFileSync(
          path.join(outPath, 'catalog-data.json'),
          JSON.stringify(transformed, null, 2),
          'utf-8'
        );
        const directOg = path.join(outPath, 'og-cover.jpg');
        if (fs.existsSync(directOg)) {
          fs.unlinkSync(directOg);
        }
      },
    },
  ];
}

function createDirectPublicUrlPlugin(publicUrl: string): Plugin {
  const baseUrl = publicUrl.endsWith('/') ? publicUrl : `${publicUrl}/`;
  return {
    name: 'direct-public-url',
    enforce: 'pre',
    transformIndexHtml(html) {
      return html.replaceAll('https://uchastok-kazan.github.io/', baseUrl);
    },
  };
}

export default defineConfig(({ mode }) => {
  const isRealtor = mode === 'realtor';
  const outDir = isRealtor ? 'dist-realtor' : 'dist';
  const publicUrl =
    process.env.VITE_PUBLIC_URL ||
    (isRealtor ? 'https://zemlya-kazan.github.io/' : 'https://uchastok-kazan.github.io/');

  return {
    base: './',
    plugins: [
      ...(isRealtor ? createRealtorPlugins(outDir, publicUrl) : [createDirectPublicUrlPlugin(publicUrl)]),
      react(),
    ],
    resolve: isRealtor
      ? {
          alias: [
            {
              find: './components/AdminPanel',
              replacement: path.resolve(__dirname, 'src/components/AdminPanelStub.tsx'),
            },
            {
              find: './components/ContactButtons',
              replacement: path.resolve(__dirname, 'src/components/ContactButtonsStub.tsx'),
            },
          ],
        }
      : undefined,
    build: {
      outDir,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/maplibre-gl')) return 'vendor-maplibre';
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'vendor-react';
            if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
            return undefined;
          },
        },
      },
    },
  };
});
