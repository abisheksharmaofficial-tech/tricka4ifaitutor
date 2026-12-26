const AUTO_RELOAD_STORAGE_KEY = 'tricka4if_auto_reload_at';
const POLL_INTERVAL_MS = 3000;
const RELOAD_COOLDOWN_MS = 3500;

interface AppVersionPayload {
  ok?: boolean;
  devMode?: boolean;
  bootId?: string;
  codeStamp?: string;
}

let installed = false;

function showAutoRefreshBanner(): void {
  try {
    if (document.getElementById('tricka4if-autorefresh-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'tricka4if-autorefresh-banner';
    banner.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:99999;padding:10px 14px;border-radius:10px;' +
      'background:rgba(11,16,28,0.96);border:1px solid rgba(16,185,129,0.45);color:#a7f3d0;' +
      'font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;' +
      'box-shadow:0 12px 32px rgba(0,0,0,0.45);pointer-events:none;';
    banner.textContent = 'কোড আপডেট হয়েছে — অটো রিফ্রেশ হচ্ছে...';
    document.body.appendChild(banner);
  } catch {
    // Ignore DOM attachment issues
  }
}

export function installCodeChangeAutoRefresh(): () => void {
  const isDevBuild =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (!isDevBuild || installed || typeof window === 'undefined') {
    return () => {};
  }
  installed = true;

  let baseline: { bootId: string; codeStamp: string } | null = null;
  let inFlight = false;
  let reloading = false;
  let sawServerRestartGap = false;

  const triggerReload = () => {
    if (reloading) return;
    try {
      const lastTs = Number(sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY) || '0');
      const now = Date.now();
      if (Number.isFinite(lastTs) && now - lastTs < RELOAD_COOLDOWN_MS) {
        return;
      }
      sessionStorage.setItem(AUTO_RELOAD_STORAGE_KEY, String(now));
    } catch {
      // Proceed even if sessionStorage is restricted
    }
    reloading = true;
    showAutoRefreshBanner();
    window.setTimeout(() => {
      window.location.reload();
    }, 220);
  };

  const checkForUpdate = async () => {
    if (inFlight || reloading || document.visibilityState === 'hidden') return;
    inFlight = true;
    try {
      const res = await fetch('/api/app-version', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) {
        if (baseline && (res.status === 502 || res.status === 503 || res.status === 504)) {
          sawServerRestartGap = true;
        }
        return;
      }
      const data = (await res.json()) as AppVersionPayload;
      if (data.devMode === false) return;
      const bootId = String(data.bootId || '').trim();
      const codeStamp = String(data.codeStamp || '').trim();
      if (!bootId && !codeStamp) return;

      if (!baseline) {
        baseline = { bootId, codeStamp };
        sawServerRestartGap = false;
        return;
      }

      if (bootId !== baseline.bootId || codeStamp !== baseline.codeStamp || sawServerRestartGap) {
        baseline = { bootId, codeStamp };
        sawServerRestartGap = false;
        triggerReload();
      }
    } catch {
      if (baseline) {
        sawServerRestartGap = true;
      }
    } finally {
      inFlight = false;
    }
  };

  void checkForUpdate();
  const intervalId = window.setInterval(() => {
    void checkForUpdate();
  }, POLL_INTERVAL_MS);

  const handleVisibilityOrFocus = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  };

  window.addEventListener('focus', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);

  return () => {
    installed = false;
    window.clearInterval(intervalId);
    window.removeEventListener('focus', handleVisibilityOrFocus);
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
  };
}
