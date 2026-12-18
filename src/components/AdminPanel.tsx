import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatPricePerSotka,
  type CatalogData,
  type LocationItem,
  type PlotItem,
  type PlotStatus,
  type SiteConfig,
} from '../data/catalog';
import {
  clearToken,
  getSavedToken,
  loadCatalogFromGitHub,
  saveCatalogToGitHub,
  saveToken,
  uploadPhotoToGitHub,
  verifyGitHubAccess,
} from '../utils/githubAdmin';

interface AdminPanelProps {
  initialCatalog: CatalogData;
  onExit: () => void;
  onCatalogUpdated: (next: CatalogData) => void;
}

type AdminTab = 'plots' | 'locations' | 'settings';

function cloneCatalog(data: CatalogData): CatalogData {
  return JSON.parse(JSON.stringify(data)) as CatalogData;
}

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AdminPanel({ initialCatalog, onExit, onCatalogUpdated }: AdminPanelProps) {
  const [token, setToken] = useState<string>(() => getSavedToken());
  const [tokenInput, setTokenInput] = useState<string>(() => getSavedToken());
  const [showToken, setShowToken] = useState(false);
  const [authStatus, setAuthStatus] = useState<'checking' | 'locked' | 'ready' | 'offline'>(
    () => (getSavedToken() ? 'checking' : 'locked')
  );
  const [authError, setAuthError] = useState<string | null>(null);

  const [draft, setDraft] = useState<CatalogData>(() => cloneCatalog(initialCatalog));
  const [remoteSha, setRemoteSha] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [tab, setTab] = useState<AdminTab>('plots');
  const [locFilter, setLocFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editingPlotKey, setEditingPlotKey] = useState<{ locId: string; plotId: string } | null>(null);
  const [editingLocId, setEditingLocId] = useState<string>(() => initialCatalog.locations[0]?.id ?? '');

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-verify saved token on mount
  useEffect(() => {
    const saved = getSavedToken();
    if (!saved) return;
    let cancelled = false;
    (async () => {
      const check = await verifyGitHubAccess(saved);
      if (cancelled) return;
      if (!check.ok) {
        setAuthError(check.error || 'Ключ не подошёл');
        setAuthStatus('locked');
        return;
      }
      try {
        const remote = await loadCatalogFromGitHub(saved);
        if (cancelled) return;
        setDraft(cloneCatalog(remote.data));
        setRemoteSha(remote.sha);
        setAuthStatus('ready');
      } catch (e) {
        if (cancelled) return;
        setAuthError(e instanceof Error ? e.message : 'Ошибка загрузки данных');
        setAuthStatus('locked');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthStatus('checking');
    const clean = tokenInput.trim();
    const check = await verifyGitHubAccess(clean);
    if (!check.ok) {
      setAuthError(check.error || 'Не удалось войти');
      setAuthStatus('locked');
      return;
    }
    try {
      const remote = await loadCatalogFromGitHub(clean);
      saveToken(clean);
      setToken(clean);
      setDraft(cloneCatalog(remote.data));
      setRemoteSha(remote.sha);
      setDirty(false);
      setAuthStatus('ready');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Ошибка загрузки каталога');
      setAuthStatus('locked');
    }
  };

  const handleLogout = () => {
    clearToken();
    setToken('');
    setTokenInput('');
    setRemoteSha('');
    setAuthStatus('locked');
    setBanner(null);
  };

  const updateDraft = (updater: (next: CatalogData) => void) => {
    setDraft((prev) => {
      const next = cloneCatalog(prev);
      updater(next);
      return next;
    });
    setDirty(true);
    setBanner(null);
  };

  const handleSaveToSite = async () => {
    if (authStatus === 'offline') {
      handleDownloadJson();
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const { newSha } = await saveCatalogToGitHub(
        token,
        draft,
        remoteSha,
        'update: правки из кабинета владельца'
      );
      setRemoteSha(newSha);
      setDirty(false);
      onCatalogUpdated(cloneCatalog(draft));
      setBanner({
        kind: 'ok',
        text: 'Сохранено! Сайт обновится для всех через 25–40 секунд.',
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Ошибка сохранения',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalog-data.json';
    a.click();
    URL.revokeObjectURL(url);
    setBanner({ kind: 'ok', text: 'Файл catalog-data.json скачан на устройство.' });
  };

  const filteredPlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: Array<{ loc: LocationItem; plot: PlotItem }> = [];
    for (const loc of draft.locations) {
      if (locFilter !== 'all' && loc.id !== locFilter) continue;
      for (const plot of loc.plots) {
        if (q) {
          const hay = `${loc.name} ${plot.title} ${plot.address} ${plot.cadastre} ${plot.price}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ loc, plot });
      }
    }
    return list;
  }, [draft.locations, locFilter, search]);

  const editingPlotData = useMemo(() => {
    if (!editingPlotKey) return null;
    const loc = draft.locations.find((l) => l.id === editingPlotKey.locId);
    const plot = loc?.plots.find((p) => p.id === editingPlotKey.plotId);
    if (!loc || !plot) return null;
    return { loc, plot };
  }, [draft.locations, editingPlotKey]);

  const editingLocation = useMemo(
    () => draft.locations.find((l) => l.id === editingLocId) ?? draft.locations[0] ?? null,
    [draft.locations, editingLocId]
  );

  const handleAddNewPlot = () => {
    const targetLocId = locFilter === 'all' ? draft.locations[0]?.id : locFilter;
    const loc = draft.locations.find((l) => l.id === targetLocId);
    if (!loc) return;
    const newId = `${loc.id.slice(0, 8)}-${Date.now().toString().slice(-4)}`;
    const newPlot: PlotItem = {
      id: newId,
      locationId: loc.id,
      title: 'Новый участок',
      shortTitle: 'Новый',
      address: `${loc.name}, ${loc.district}`,
      cadastre: '16:20:000000:0000',
      price: 1000000,
      areaSotok: 6,
      areaSqm: 600,
      landUse: 'Земли населённых пунктов, ИЖС',
      status: 'available',
      statusNote: 'Ровный участок ИЖС',
      coords: [...loc.coords] as [number, number],
      communications: {
        gas: 'Газ проходит перед участком',
        electricity: 'Электричество проходит перед участком',
        road: 'Удобный заезд',
      },
      documents: ['Собственность, без обременений', 'Прямая продажа от собственника'],
      highlights: ['Ровный участок правильной формы', 'Удобный подъезд'],
      description: 'Участок ИЖС от собственника, без комиссий и посредников.',
      photos: loc.coverPhoto ? [{ src: loc.coverPhoto, caption: loc.name }] : [],
    };
    updateDraft((next) => {
      const target = next.locations.find((l) => l.id === loc.id);
      target?.plots.unshift(newPlot);
    });
    setEditingPlotKey({ locId: loc.id, plotId: newId });
  };

  const handleDeletePlot = (locId: string, plotId: string, title: string) => {
    if (!window.confirm(`Удалить участок «${title}» с сайта?`)) return;
    updateDraft((next) => {
      const loc = next.locations.find((l) => l.id === locId);
      if (loc) loc.plots = loc.plots.filter((p) => p.id !== plotId);
    });
    setEditingPlotKey(null);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingPlotData) return;
    if (authStatus !== 'ready' || !token) {
      setBanner({ kind: 'err', text: 'Для загрузки фото войдите по ключу доступа.' });
      return;
    }
    setUploadingPhoto(true);
    setBanner(null);
    try {
      const src = await uploadPhotoToGitHub(token, file, editingPlotData.plot.id);
      updateDraft((next) => {
        const loc = next.locations.find((l) => l.id === editingPlotData.loc.id);
        const p = loc?.plots.find((x) => x.id === editingPlotData.plot.id);
        p?.photos.push({ src, caption: p.title });
      });
      setBanner({
        kind: 'ok',
        text: 'Фото загружено! Нажмите «Сохранить на сайт», чтобы оно появилось в карточке.',
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Не удалось загрузить фото',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  // === LOGIN SCREEN ===
  if (authStatus === 'locked' || authStatus === 'checking') {
    return (
      <div className="adm-shell">
        <div className="adm-login-wrap">
          <div className="adm-login-card">
            <button type="button" className="adm-back-link" onClick={onExit}>
              <ArrowLeft size={16} />
              Вернуться на сайт
            </button>

            <div className="adm-login-icon">
              <KeyRound size={24} />
            </div>
            <h1 className="adm-login-title">Кабинет владельца</h1>
            <p className="adm-login-sub">
              Здесь можно менять цены, описания, статусы и фото участков прямо с телефона или
              компьютера. Изменения публикуются на сайт за 30 секунд.
            </p>

            <form onSubmit={handleLogin} className="adm-login-form">
              <label className="adm-label" htmlFor="adm-token-input">
                Ключ доступа владельца
              </label>
              <div className="adm-pass-wrap">
                <input
                  id="adm-token-input"
                  type={showToken ? 'text' : 'password'}
                  className="adm-input"
                  placeholder="Вставьте ключ (начинается на github_pat_...)"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  autoComplete="off"
                  disabled={authStatus === 'checking'}
                />
                <button
                  type="button"
                  className="adm-pass-toggle"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Скрыть ключ' : 'Показать ключ'}
                >
                  {showToken ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {authError && <div className="adm-alert adm-alert--err">{authError}</div>}

              <button
                type="submit"
                className="adm-btn-primary adm-btn-full"
                disabled={authStatus === 'checking' || !tokenInput.trim()}
              >
                {authStatus === 'checking' ? 'Проверяю ключ...' : 'Войти и запомнить на устройстве'}
              </button>
            </form>

            <details className="adm-details">
              <summary>Как создать ключ доступа один раз (1 минута)</summary>
              <ol className="adm-steps">
                <li>
                  Откройте{' '}
                  <a
                    href="https://github.com/settings/personal-access-tokens/new"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    страницу создания ключа GitHub
                  </a>
                  .
                </li>
                <li>
                  В поле <b>Token name</b> напишите например <code>Кабинет сайта</code>, срок
                  выберите максимальный (или без срока).
                </li>
                <li>
                  В разделе <b>Resource owner</b> выберите <code>uchastok-kazan</code>, а в{' '}
                  <b>Repository access</b> — <b>Only select repositories</b> →{' '}
                  <code>uchastok-kazan.github.io</code>.
                </li>
                <li>
                  В <b>Permissions → Repository permissions → Contents</b> выберите{' '}
                  <b>Read and write</b>, нажмите внизу зелёную кнопку <b>Generate token</b> и
                  вставьте ключ в поле выше.
                </li>
              </ol>
            </details>

            <button
              type="button"
              className="adm-demo-btn"
              onClick={() => setAuthStatus('offline')}
            >
              Открыть без ключа (только просмотр и скачивание файла)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === MAIN ADMIN WORKSPACE ===
  return (
    <div className="adm-shell">
      <header className="adm-topbar">
        <div className="adm-topbar-left">
          <button type="button" className="adm-icon-btn" onClick={onExit} title="Вернуться на сайт">
            <ArrowLeft size={18} />
            <span>На сайт</span>
          </button>
          <span className="adm-topbar-title">Кабинет владельца</span>
        </div>

        <div className="adm-topbar-right">
          <button
            type="button"
            className={`adm-save-btn ${dirty ? 'is-dirty' : ''}`}
            onClick={handleSaveToSite}
            disabled={saving || (!dirty && authStatus === 'ready')}
          >
            {saving ? (
              'Сохраняю...'
            ) : authStatus === 'offline' ? (
              <>
                <Download size={16} />
                Скачать JSON
              </>
            ) : dirty ? (
              <>
                <Save size={16} />
                Сохранить на сайт
              </>
            ) : (
              <>
                <Check size={16} />
                Сохранено
              </>
            )}
          </button>

          {authStatus === 'ready' && (
            <button
              type="button"
              className="adm-icon-btn adm-logout-btn"
              onClick={handleLogout}
              title="Выйти с этого устройства"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </header>

      {banner && (
        <div className={`adm-banner adm-banner--${banner.kind}`}>
          <span>{banner.text}</span>
          {banner.kind === 'ok' && (
            <button type="button" className="adm-banner-link" onClick={onExit}>
              Открыть сайт →
            </button>
          )}
        </div>
      )}

      {authStatus === 'offline' && (
        <div className="adm-banner adm-banner--info">
          <span>Режим просмотра без ключа. Для прямой публикации на сайт войдите по ключу.</span>
          <button type="button" className="adm-banner-link" onClick={() => setAuthStatus('locked')}>
            Ввести ключ
          </button>
        </div>
      )}

      <nav className="adm-tabs" role="tablist">
        <button
          type="button"
          className={`adm-tab ${tab === 'plots' ? 'active' : ''}`}
          onClick={() => {
            setTab('plots');
            setEditingPlotKey(null);
          }}
        >
          Участки и цены ({draft.locations.reduce((a, l) => a + l.plots.length, 0)})
        </button>
        <button
          type="button"
          className={`adm-tab ${tab === 'locations' ? 'active' : ''}`}
          onClick={() => setTab('locations')}
        >
          Локации ({draft.locations.length})
        </button>
        <button
          type="button"
          className={`adm-tab ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          Контакты и сайт
        </button>
      </nav>

      <main className="adm-content">
        {/* ===== TAB 1: PLOTS & PRICES ===== */}
        {tab === 'plots' && !editingPlotData && (
          <div className="adm-section">
            <div className="adm-toolbar">
              <div className="adm-search-wrap">
                <Search size={16} className="adm-search-ico" />
                <input
                  type="search"
                  className="adm-input adm-search-input"
                  placeholder="Поиск по улице, цене или кадастру..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <button type="button" className="adm-btn-secondary" onClick={handleAddNewPlot}>
                <Plus size={16} />
                Добавить участок
              </button>
            </div>

            <div className="adm-chip-row">
              <button
                type="button"
                className={`adm-chip ${locFilter === 'all' ? 'active' : ''}`}
                onClick={() => setLocFilter('all')}
              >
                Все
              </button>
              {draft.locations.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  className={`adm-chip ${locFilter === loc.id ? 'active' : ''}`}
                  onClick={() => setLocFilter(loc.id)}
                >
                  {loc.shortName} ({loc.plots.length})
                </button>
              ))}
            </div>

            <div className="adm-plot-grid">
              {filteredPlots.map(({ loc, plot }) => (
                <div
                  key={plot.id}
                  className={`adm-plot-row ${plot.hidden ? 'is-hidden' : ''}`}
                >
                  <img
                    src={plot.photos[0]?.src || loc.coverPhoto}
                    alt={plot.title}
                    className="adm-plot-thumb"
                    loading="lazy"
                  />

                  <div className="adm-plot-info">
                    <div className="adm-plot-loc">{loc.shortName}</div>
                    <div className="adm-plot-name">{plot.title}</div>
                    <div className="adm-plot-meta tabular">
                      {String(plot.areaSotok).replace('.', ',')} сот. · {plot.cadastre}
                    </div>
                  </div>

                  <div className="adm-plot-quick">
                    <label className="adm-quick-price">
                      <span>Цена, ₽</span>
                      <input
                        type="number"
                        step={10000}
                        className="adm-input adm-input-sm tabular"
                        value={plot.price}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          updateDraft((next) => {
                            const l = next.locations.find((x) => x.id === loc.id);
                            const p = l?.plots.find((x) => x.id === plot.id);
                            if (p) p.price = val;
                          });
                        }}
                      />
                    </label>

                    <div className="adm-quick-actions">
                      <select
                        className="adm-select adm-select-sm"
                        aria-label="Статус участка"
                        value={plot.hidden ? 'hidden' : plot.status}
                        onChange={(e) => {
                          const v = e.target.value;
                          updateDraft((next) => {
                            const l = next.locations.find((x) => x.id === loc.id);
                            const p = l?.plots.find((x) => x.id === plot.id);
                            if (!p) return;
                            if (v === 'hidden') {
                              p.hidden = true;
                            } else {
                              p.hidden = false;
                              p.status = v as PlotStatus;
                            }
                          });
                        }}
                      >
                        <option value="available">В продаже</option>
                        <option value="reserved">Забронирован</option>
                        <option value="sold">Продан</option>
                        <option value="hidden">Скрыт с сайта</option>
                      </select>

                      <button
                        type="button"
                        className="adm-btn-outline"
                        onClick={() => setEditingPlotKey({ locId: loc.id, plotId: plot.id })}
                      >
                        Изменить
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===== PLOT DETAIL EDITOR ===== */}
        {tab === 'plots' && editingPlotData && (
          <div className="adm-editor">
            <div className="adm-editor-head">
              <button
                type="button"
                className="adm-back-link"
                onClick={() => setEditingPlotKey(null)}
              >
                <ArrowLeft size={16} />
                К списку участков
              </button>
              <span className="adm-editor-loc">{editingPlotData.loc.name}</span>
            </div>

            <div className="adm-card">
              <h2 className="adm-card-title">Основное и цена</h2>

              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Название участка</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.title}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.title = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Короткая подпись на карте</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.shortTitle}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.shortTitle = v;
                      });
                    }}
                  />
                </label>
              </div>

              <div className="adm-grid-3">
                <label className="adm-field">
                  <span className="adm-label">
                    Цена, ₽{' '}
                    <em className="adm-hint-inline">
                      ({formatPricePerSotka(editingPlotData.plot.price, editingPlotData.plot.areaSotok)})
                    </em>
                  </span>
                  <input
                    type="number"
                    step={10000}
                    className="adm-input tabular"
                    value={editingPlotData.plot.price}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.price = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Площадь (соток)</span>
                  <input
                    type="number"
                    step={0.01}
                    className="adm-input tabular"
                    value={editingPlotData.plot.areaSotok}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) {
                          p.areaSotok = v;
                          p.areaSqm = Math.round(v * 100);
                        }
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Статус</span>
                  <select
                    className="adm-select"
                    value={editingPlotData.plot.status}
                    onChange={(e) => {
                      const v = e.target.value as PlotStatus;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.status = v;
                      });
                    }}
                  >
                    <option value="available">В продаже</option>
                    <option value="reserved">Забронирован</option>
                    <option value="sold">Продан</option>
                  </select>
                </label>
              </div>

              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Короткий бейдж на фото</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.statusNote}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.statusNote = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-check-field">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPlotData.plot.hidden)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.hidden = checked;
                      });
                    }}
                  />
                  <span>Скрыть участок с сайта (покупатели не увидят)</span>
                </label>
              </div>
            </div>

            <div className="adm-card">
              <h2 className="adm-card-title">Адрес, описание и коммуникации</h2>

              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Адрес</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.address}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.address = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Кадастровый номер</span>
                  <input
                    className="adm-input tabular"
                    value={editingPlotData.plot.cadastre}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.cadastre = v;
                      });
                    }}
                  />
                </label>
              </div>

              <label className="adm-field">
                <span className="adm-label">Описание («Об участке»)</span>
                <textarea
                  className="adm-textarea"
                  rows={4}
                  value={editingPlotData.plot.description}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateDraft((next) => {
                      const p = next.locations
                        .find((l) => l.id === editingPlotData.loc.id)
                        ?.plots.find((x) => x.id === editingPlotData.plot.id);
                      if (p) p.description = v;
                    });
                  }}
                />
              </label>

              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Газ</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.communications.gas}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.communications.gas = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Электричество</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.communications.electricity}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.communications.electricity = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Дорога</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.communications.road}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.communications.road = v;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Категория земли</span>
                  <input
                    className="adm-input"
                    value={editingPlotData.plot.landUse}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.landUse = v;
                      });
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="adm-card">
              <h2 className="adm-card-title">Плюсы и документы</h2>
              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Главные плюсы (каждый с новой строки)</span>
                  <textarea
                    className="adm-textarea"
                    rows={5}
                    value={editingPlotData.plot.highlights.join('\n')}
                    onChange={(e) => {
                      const arr = linesToArray(e.target.value);
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.highlights = arr;
                      });
                    }}
                  />
                </label>

                <label className="adm-field">
                  <span className="adm-label">Документы и условия (с новой строки)</span>
                  <textarea
                    className="adm-textarea"
                    rows={5}
                    value={editingPlotData.plot.documents.join('\n')}
                    onChange={(e) => {
                      const arr = linesToArray(e.target.value);
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.documents = arr;
                      });
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="adm-card">
              <div className="adm-card-head-row">
                <h2 className="adm-card-title">
                  Фотографии ({editingPlotData.plot.photos.length})
                </h2>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleUploadPhoto}
                />
                <button
                  type="button"
                  className="adm-btn-secondary"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                >
                  <Upload size={15} />
                  {uploadingPhoto ? 'Загружаю...' : 'Загрузить фото'}
                </button>
              </div>
              <p className="adm-help-text">
                Первое фото — обложка участка. Стрелками можно поменять порядок.
              </p>

              <div className="adm-photo-grid">
                {editingPlotData.plot.photos.map((ph, idx) => (
                  <div key={`${ph.src}-${idx}`} className="adm-photo-item">
                    <img src={ph.src} alt="" loading="lazy" />
                    <div className="adm-photo-bar">
                      <button
                        type="button"
                        disabled={idx === 0}
                        title="Сдвинуть влево"
                        onClick={() =>
                          updateDraft((next) => {
                            const p = next.locations
                              .find((l) => l.id === editingPlotData.loc.id)
                              ?.plots.find((x) => x.id === editingPlotData.plot.id);
                            if (!p || idx === 0) return;
                            [p.photos[idx - 1], p.photos[idx]] = [p.photos[idx], p.photos[idx - 1]];
                          })
                        }
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editingPlotData.plot.photos.length - 1}
                        title="Сдвинуть вправо"
                        onClick={() =>
                          updateDraft((next) => {
                            const p = next.locations
                              .find((l) => l.id === editingPlotData.loc.id)
                              ?.plots.find((x) => x.id === editingPlotData.plot.id);
                            if (!p || idx >= p.photos.length - 1) return;
                            [p.photos[idx + 1], p.photos[idx]] = [p.photos[idx], p.photos[idx + 1]];
                          })
                        }
                      >
                        <ChevronRight size={15} />
                      </button>
                      <button
                        type="button"
                        className="adm-photo-del"
                        title="Удалить фото"
                        onClick={() =>
                          updateDraft((next) => {
                            const p = next.locations
                              .find((l) => l.id === editingPlotData.loc.id)
                              ?.plots.find((x) => x.id === editingPlotData.plot.id);
                            if (p) p.photos.splice(idx, 1);
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <details className="adm-details adm-details-card">
              <summary>Дополнительно: координаты и удаление участка</summary>
              <div className="adm-grid-2" style={{ marginTop: 12 }}>
                <label className="adm-field">
                  <span className="adm-label">Долгота (lon)</span>
                  <input
                    type="number"
                    step={0.00001}
                    className="adm-input tabular"
                    value={editingPlotData.plot.coords[0]}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.coords = [v, p.coords[1]];
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Широта (lat)</span>
                  <input
                    type="number"
                    step={0.00001}
                    className="adm-input tabular"
                    value={editingPlotData.plot.coords[1]}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      updateDraft((next) => {
                        const p = next.locations
                          .find((l) => l.id === editingPlotData.loc.id)
                          ?.plots.find((x) => x.id === editingPlotData.plot.id);
                        if (p) p.coords = [p.coords[0], v];
                      });
                    }}
                  />
                </label>
              </div>
              <button
                type="button"
                className="adm-btn-danger"
                style={{ marginTop: 14 }}
                onClick={() =>
                  handleDeletePlot(
                    editingPlotData.loc.id,
                    editingPlotData.plot.id,
                    editingPlotData.plot.title
                  )
                }
              >
                <Trash2 size={15} />
                Удалить этот участок
              </button>
            </details>
          </div>
        )}

        {/* ===== TAB 2: LOCATIONS ===== */}
        {tab === 'locations' && editingLocation && (
          <div className="adm-section">
            <div className="adm-chip-row">
              {draft.locations.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  className={`adm-chip ${editingLocation.id === loc.id ? 'active' : ''}`}
                  onClick={() => setEditingLocId(loc.id)}
                >
                  {loc.shortName}
                </button>
              ))}
            </div>

            <div className="adm-card">
              <h2 className="adm-card-title">{editingLocation.name}</h2>
              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Полное название (в списке и карточке)</span>
                  <input
                    className="adm-input"
                    value={editingLocation.name}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const l = next.locations.find((x) => x.id === editingLocation.id);
                        if (l) l.name = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Короткое название (кнопка на карте)</span>
                  <input
                    className="adm-input"
                    value={editingLocation.shortName}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const l = next.locations.find((x) => x.id === editingLocation.id);
                        if (l) l.shortName = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Район</span>
                  <input
                    className="adm-input"
                    value={editingLocation.district}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const l = next.locations.find((x) => x.id === editingLocation.id);
                        if (l) l.district = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Направление</span>
                  <input
                    className="adm-input"
                    value={editingLocation.direction}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const l = next.locations.find((x) => x.id === editingLocation.id);
                        if (l) l.direction = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Время до Казани</span>
                  <input
                    className="adm-input"
                    value={editingLocation.driveTime}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        const l = next.locations.find((x) => x.id === editingLocation.id);
                        if (l) l.driveTime = v;
                      });
                    }}
                  />
                </label>
              </div>

              <label className="adm-field">
                <span className="adm-label">Описание локации</span>
                <textarea
                  className="adm-textarea"
                  rows={3}
                  value={editingLocation.summary}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateDraft((next) => {
                      const l = next.locations.find((x) => x.id === editingLocation.id);
                      if (l) l.summary = v;
                    });
                  }}
                />
              </label>

              <label className="adm-field">
                <span className="adm-label">Плюсы локации (каждый с новой строки)</span>
                <textarea
                  className="adm-textarea"
                  rows={5}
                  value={editingLocation.features.join('\n')}
                  onChange={(e) => {
                    const arr = linesToArray(e.target.value);
                    updateDraft((next) => {
                      const l = next.locations.find((x) => x.id === editingLocation.id);
                      if (l) l.features = arr;
                    });
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* ===== TAB 3: SITE CONTACTS & SETTINGS ===== */}
        {tab === 'settings' && (
          <div className="adm-section">
            <div className="adm-card">
              <h2 className="adm-card-title">Название и контакты сайта</h2>
              <div className="adm-grid-2">
                <label className="adm-field">
                  <span className="adm-label">Название (строка 1)</span>
                  <input
                    className="adm-input"
                    value={draft.siteConfig.brandLine1}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.brandLine1 = v;
                        next.siteConfig.brand = `${v} ${next.siteConfig.brandLine2}`.trim();
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Название (строка 2)</span>
                  <input
                    className="adm-input"
                    value={draft.siteConfig.brandLine2}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.brandLine2 = v;
                        next.siteConfig.brand = `${next.siteConfig.brandLine1} ${v}`.trim();
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Телефон для отображения</span>
                  <input
                    className="adm-input tabular"
                    value={draft.siteConfig.phoneDisplay}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.phoneDisplay = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Номер для звонка и WhatsApp (цифры, с 7)</span>
                  <input
                    className="adm-input tabular"
                    value={draft.siteConfig.whatsappPhone}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      updateDraft((next) => {
                        next.siteConfig.whatsappPhone = digits;
                        next.siteConfig.phoneHref = digits ? `tel:+${digits}` : '';
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Ссылка на Telegram</span>
                  <input
                    className="adm-input"
                    value={draft.siteConfig.telegramUrl}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.telegramUrl = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">Прямая ссылка на чат в MAX</span>
                  <input
                    className="adm-input"
                    value={draft.siteConfig.maxProfileUrl}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.maxProfileUrl = v;
                      });
                    }}
                  />
                </label>
              </div>
            </div>

            <details className="adm-details adm-details-card">
              <summary>Резервная копия и настройки доступа</summary>
              <div className="adm-grid-2" style={{ marginTop: 12 }}>
                <label className="adm-field">
                  <span className="adm-label">Подзаголовок на ПК</span>
                  <input
                    className="adm-input"
                    value={draft.siteConfig.subtitle}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((next) => {
                        next.siteConfig.subtitle = v;
                      });
                    }}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">ID счётчика Яндекс Метрики</span>
                  <input
                    type="number"
                    className="adm-input tabular"
                    value={draft.siteConfig.ymCounterId ?? ''}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      updateDraft((next) => {
                        (next.siteConfig as SiteConfig).ymCounterId = n || undefined;
                      });
                    }}
                  />
                </label>
              </div>
              <div className="adm-backup-row">
                <button type="button" className="adm-btn-outline" onClick={handleDownloadJson}>
                  <Download size={15} />
                  Скачать резервную копию (JSON)
                </button>
                {authStatus === 'ready' && (
                  <button type="button" className="adm-btn-danger" onClick={handleLogout}>
                    <LogOut size={15} />
                    Забыть ключ на этом устройстве
                  </button>
                )}
              </div>
            </details>
          </div>
        )}
      </main>
    </div>
  );
}
