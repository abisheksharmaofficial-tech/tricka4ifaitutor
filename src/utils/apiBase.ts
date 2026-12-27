const rawBase =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL
    ? String(
        (import.meta as unknown as { env?: Record<string, string | undefined> }).env!
          .VITE_API_BASE_URL
      ).trim()
    : '';

export const API_BASE_URL = rawBase.replace(/\/+$/, '');

export function getApiUrl(pathOrUrl: string): string {
  if (!API_BASE_URL) return pathOrUrl;
  if (pathOrUrl.startsWith('/api/') || pathOrUrl === '/model.glb') {
    return `${API_BASE_URL}${pathOrUrl}`;
  }
  return pathOrUrl;
}

let interceptorInstalled = false;

export function installApiFetchInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined' || !API_BASE_URL) return;
  interceptorInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && (input.startsWith('/api/') || input === '/model.glb')) {
      return nativeFetch(getApiUrl(input), {
        credentials: 'include',
        ...init,
      });
    }
    if (input instanceof URL && input.origin === window.location.origin) {
      if (input.pathname.startsWith('/api/') || input.pathname === '/model.glb') {
        return nativeFetch(`${API_BASE_URL}${input.pathname}${input.search}`, {
          credentials: 'include',
          ...init,
        });
      }
    }
    return nativeFetch(input, init);
  };
}

let sharedGestureUnlocked = false;

export function unlockBrowserAudioGesture(): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx && !sharedGestureUnlocked) {
      const ctx = new Ctx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.00001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(0);
      osc.stop(ctx.currentTime + 0.015);
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 80);
      sharedGestureUnlocked = true;
    }
  } catch {
    // Ignore audio context restriction if unavailable
  }
}
