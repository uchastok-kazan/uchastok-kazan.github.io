declare global {
  interface Window {
    ym?: (counterId: number, action: string, ...args: unknown[]) => void;
    __YM_COUNTER_ID__?: number;
  }
}

export function initAnalytics(counterId?: number): void {
  if (!counterId || typeof window === 'undefined') return;
  if (window.__YM_COUNTER_ID__ === counterId && typeof window.ym === 'function') return;
  window.__YM_COUNTER_ID__ = counterId;

  (function (m: Window & Record<string, unknown>, e: Document, t: string, r: string, i: string) {
    m[i] =
      m[i] ||
      function (...args: unknown[]) {
        const fn = m[i] as { a?: unknown[][] };
        (fn.a = fn.a || []).push(args);
      };
    (m[i] as { l?: number }).l = Date.now();
    const k = e.createElement(t) as HTMLScriptElement;
    const a = e.getElementsByTagName(t)[0];
    k.async = true;
    k.src = r;
    a?.parentNode?.insertBefore(k, a);
  })(window as unknown as Window & Record<string, unknown>, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');

  window.ym?.(counterId, 'init', {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: true,
    trackHash: true,
  });
}

export function trackEvent(goal: string, params?: Record<string, string | number | boolean>): void {
  if (typeof window === 'undefined') return;
  const id = window.__YM_COUNTER_ID__;
  if (id && typeof window.ym === 'function') {
    window.ym(id, 'reachGoal', goal, params);
  }
}

export function trackPageView(hashPath: string): void {
  if (typeof window === 'undefined') return;
  const id = window.__YM_COUNTER_ID__;
  if (id && typeof window.ym === 'function') {
    window.ym(id, 'hit', `${window.location.origin}${window.location.pathname}${hashPath}`);
  }
}
