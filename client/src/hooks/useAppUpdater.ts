import { useCallback, useEffect, useState } from 'react';
import {
  UpdateInfo,
  UpdateProgress,
  desktopBridge,
  isTauriApp,
} from '../services/desktopBridge';

const DISMISSED_KEY = 'zentick:dismissedRelease';
const WEB_APP_VERSION = '2.2.10';

function detectWebPlatform(): { label: string; matchAsset: (name: string) => boolean } {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
    return { label: 'iOS', matchAsset: (n) => n.endsWith('.ipa') };
  }
  if (ua.includes('android')) {
    return { label: 'Android', matchAsset: (n) => n.endsWith('.apk') };
  }
  if (ua.includes('windows')) {
    return {
      label: 'Windows',
      matchAsset: (n) => (n.includes('setup') && n.endsWith('.exe')) || n.endsWith('.exe'),
    };
  }
  if (ua.includes('mac')) {
    return { label: 'macOS', matchAsset: (n) => n.endsWith('.dmg') };
  }
  return { label: 'Web', matchAsset: () => false };
}

async function fetchManualWebReleaseInfo(): Promise<UpdateInfo | null> {
  try {
    const res = await fetch('https://api.github.com/repos/Mrooze-zeng/zentick/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name: string; browser_download_url: string }>;
    };
    const tag = json.tag_name || '';
    const latestVersion = tag.replace(/^v/i, '');
    const plat = detectWebPlatform();
    const assets = json.assets || [];
    const picked = assets.find((a) => plat.matchAsset(a.name.toLowerCase()));

    return {
      // PWA auto-updates from GitHub Pages; never nag with native binary update badges
      hasUpdate: false,
      platform: 'pwa',
      currentVersion: WEB_APP_VERSION,
      latestVersion: latestVersion || WEB_APP_VERSION,
      releaseName: json.name || tag || `v${WEB_APP_VERSION}`,
      releaseNotes: json.body || '',
      htmlUrl: json.html_url || 'https://github.com/Mrooze-zeng/zentick/releases/latest',
      downloadUrl: picked?.browser_download_url || null,
      assetName: picked?.name || null,
      publishedAt: json.published_at || '',
    };
  } catch {
    return null;
  }
}

export function useAppUpdater() {
  const tauriMode = isTauriApp();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [pwaReloadReady, setPwaReloadReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkForUpdate = useCallback(
    async (manual = false) => {
      // In Web / PWA mode, skip automatic native-release nag; only query on manual click
      if (!tauriMode && !manual) {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
        }
        return null;
      }

      setChecking(true);
      setError(null);
      try {
        const info = tauriMode
          ? await desktopBridge.checkUpdate()
          : await fetchManualWebReleaseInfo();
        if (info) {
          setUpdateInfo(info);
          if (manual) {
            setDismissed(false);
          } else {
            const prevDismissed = localStorage.getItem(DISMISSED_KEY);
            if (prevDismissed === info.latestVersion) {
              setDismissed(true);
            }
          }
        }
        return info;
      } catch (err) {
        if (manual) {
          setError(err instanceof Error ? err.message : String(err));
        }
        return null;
      } finally {
        setChecking(false);
      }
    },
    [tauriMode]
  );

  useEffect(() => {
    if (!tauriMode) {
      // In Web / PWA mode, detect genuine Service Worker updates for the web app itself
      if (!('serviceWorker' in navigator)) return;
      let regRef: ServiceWorkerRegistration | null = null;
      const onUpdateFound = () => {
        const installing = regRef?.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setPwaReloadReady(true);
            setUpdateInfo({
              hasUpdate: true,
              platform: 'pwa',
              currentVersion: WEB_APP_VERSION,
              latestVersion: '最新网页版',
              releaseName: 'ZenTick PWA 新版本已就绪',
              releaseNotes: '检测到最新的网页版更新，点击「立即更新」刷新页面即可体验最新版本。',
              htmlUrl: 'https://github.com/Mrooze-zeng/zentick/releases/latest',
              downloadUrl: null,
              assetName: 'PWA 网页缓存更新',
              publishedAt: '',
            });
          }
        });
      };
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        regRef = reg;
        if (reg.waiting) {
          setPwaReloadReady(true);
        }
        reg.addEventListener('updatefound', onUpdateFound);
      });
      return () => {
        regRef?.removeEventListener('updatefound', onUpdateFound);
      };
    }

    const unsubAvail = desktopBridge.onUpdateAvailable((info) => {
      if (!info.hasUpdate) return;
      setUpdateInfo(info);
      const prevDismissed = localStorage.getItem(DISMISSED_KEY);
      setDismissed(prevDismissed === info.latestVersion);
    });
    const unsubProg = desktopBridge.onUpdateProgress((p) => {
      setProgress(p);
    });

    const timer = setTimeout(() => {
      void checkForUpdate(false);
    }, 5000);

    return () => {
      clearTimeout(timer);
      unsubAvail();
      unsubProg();
    };
  }, [tauriMode, checkForUpdate]);

  const startUpdate = useCallback(async () => {
    if (!tauriMode && pwaReloadReady) {
      window.location.reload();
      return;
    }
    if (!updateInfo) return;
    setUpdating(true);
    setError(null);
    try {
      const result = await desktopBridge.performUpdate(updateInfo);
      if (result && result.startsWith('http') && tauriMode) {
        window.open(result, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUpdating(false);
    }
  }, [tauriMode, pwaReloadReady, updateInfo]);

  const dismissUpdate = useCallback(() => {
    if (updateInfo?.latestVersion) {
      localStorage.setItem(DISMISSED_KEY, updateInfo.latestVersion);
    }
    setDismissed(true);
  }, [updateInfo]);

  const showBadge = tauriMode
    ? Boolean(updateInfo?.hasUpdate && !dismissed)
    : Boolean(pwaReloadReady && !dismissed);

  return {
    updateInfo,
    showBadge,
    checking,
    updating,
    progress,
    error,
    checkForUpdate,
    startUpdate,
    dismissUpdate,
  };
}
