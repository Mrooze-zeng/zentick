import { useCallback, useEffect, useState } from 'react';
import {
  UpdateInfo,
  UpdateProgress,
  desktopBridge,
  isTauriApp,
} from '../services/desktopBridge';

const DISMISSED_KEY = 'zentick:dismissedRelease';
const WEB_CURRENT_VERSION = '2.2.0';

function parseSemver(v: string): [number, number, number] {
  const clean = v.trim().replace(/^v/i, '').split('-')[0];
  const [a = 0, b = 0, c = 0] = clean.split('.').map((n) => Number(n) || 0);
  return [a, b, c];
}

function isNewer(latest: string, current: string): boolean {
  const [la, lb, lc] = parseSemver(latest);
  const [ca, cb, cc] = parseSemver(current);
  if (la !== ca) return la > ca;
  if (lb !== cb) return lb > cb;
  return lc > cc;
}

async function fetchGithubReleaseWeb(): Promise<UpdateInfo | null> {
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
    const ua = navigator.userAgent.toLowerCase();
    const assets = json.assets || [];
    let picked = assets.find((a) =>
      ua.includes('android')
        ? a.name.toLowerCase().endsWith('.apk')
        : a.name.toLowerCase().includes('setup') && a.name.toLowerCase().endsWith('.exe')
    );
    if (!picked && !ua.includes('android')) {
      picked = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));
    }

    return {
      hasUpdate: Boolean(latestVersion) && isNewer(latestVersion, WEB_CURRENT_VERSION),
      currentVersion: WEB_CURRENT_VERSION,
      latestVersion,
      releaseName: json.name || tag,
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
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkForUpdate = useCallback(async (manual = false) => {
    setChecking(true);
    setError(null);
    try {
      const info = isTauriApp()
        ? await desktopBridge.checkUpdate()
        : await fetchGithubReleaseWeb();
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
  }, []);

  useEffect(() => {
    const unsubAvail = desktopBridge.onUpdateAvailable((info) => {
      setUpdateInfo(info);
      const prevDismissed = localStorage.getItem(DISMISSED_KEY);
      setDismissed(prevDismissed === info.latestVersion);
    });
    const unsubProg = desktopBridge.onUpdateProgress((p) => {
      setProgress(p);
    });

    // Initial passive check 5s after mount
    const timer = setTimeout(() => {
      void checkForUpdate(false);
    }, 5000);

    return () => {
      clearTimeout(timer);
      unsubAvail();
      unsubProg();
    };
  }, [checkForUpdate]);

  const startUpdate = useCallback(async () => {
    if (!updateInfo) return;
    setUpdating(true);
    setError(null);
    try {
      const result = await desktopBridge.performUpdate(updateInfo);
      // On mobile/web where Rust returns the download URL instead of spawning installer
      if (result && result.startsWith('http') && isTauriApp()) {
        window.open(result, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUpdating(false);
    }
  }, [updateInfo]);

  const dismissUpdate = useCallback(() => {
    if (updateInfo?.latestVersion) {
      localStorage.setItem(DISMISSED_KEY, updateInfo.latestVersion);
    }
    setDismissed(true);
  }, [updateInfo]);

  const showBadge = Boolean(updateInfo?.hasUpdate && !dismissed);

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
