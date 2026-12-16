export interface WidgetAnimState {
  expanded: boolean;
  phase: 'expanded' | 'collapsing' | 'collapsed';
  origin: string;
}

export interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  htmlUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  publishedAt: string;
}

export interface UpdateProgress {
  downloaded: number;
  total: number;
  percent: number;
  stage: string;
}

interface TauriGlobal {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  event?: {
    listen: <T = unknown>(
      event: string,
      handler: (evt: { payload: T }) => void
    ) => Promise<() => void>;
  };
  window?: {
    getCurrentWindow: () => {
      startDragging: () => Promise<void>;
    };
  };
}

function getTauri(): TauriGlobal | undefined {
  return (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
}

export function isTauriApp(): boolean {
  return Boolean(getTauri()?.core?.invoke);
}

export function isDesktopApp(): boolean {
  return isTauriApp() || Boolean(window.electronAPI?.isElectron);
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const invoke = getTauri()?.core?.invoke;
  if (!invoke) {
    throw new Error('Tauri runtime not available');
  }
  return invoke<T>(cmd, args);
}

export async function tauriListen<T>(
  event: string,
  cb: (payload: T) => void
): Promise<() => void> {
  const listen = getTauri()?.event?.listen;
  if (!listen) return () => {};
  return listen<T>(event, (e) => cb(e.payload));
}

export const desktopBridge = {
  isDesktop: () => isDesktopApp(),
  isTauri: () => isTauriApp(),

  async openWidgetMode(): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('open_widget_mode');
    if (window.electronAPI?.openWidgetMode) return window.electronAPI.openWidgetMode();
    return false;
  },

  async openFullMode(): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('open_full_mode');
    if (window.electronAPI?.openFullMode) return window.electronAPI.openFullMode();
    return false;
  },

  async hideToTray(): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('hide_to_tray');
    if (window.electronAPI?.hideToTray) return window.electronAPI.hideToTray();
    return false;
  },

  async toggleAlwaysOnTop(): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('toggle_always_on_top');
    if (window.electronAPI?.toggleAlwaysOnTop) return window.electronAPI.toggleAlwaysOnTop();
    return false;
  },

  async getAlwaysOnTop(): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('get_always_on_top');
    if (window.electronAPI?.getAlwaysOnTop) return window.electronAPI.getAlwaysOnTop();
    return false;
  },

  async setWidgetExpanded(expanded: boolean): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('set_widget_expanded', { expanded });
    if (window.electronAPI?.setWidgetExpanded) return window.electronAPI.setWidgetExpanded(expanded);
    return expanded;
  },

  async setWidgetLocked(locked: boolean): Promise<boolean> {
    if (isTauriApp()) return tauriInvoke<boolean>('set_widget_locked', { locked });
    if (window.electronAPI?.setWidgetLocked) return window.electronAPI.setWidgetLocked(locked);
    return locked;
  },

  startDragging(): void {
    const win = getTauri()?.window?.getCurrentWindow?.();
    if (win?.startDragging) {
      win.startDragging().catch(() => {});
    }
  },

  async checkUpdate(): Promise<UpdateInfo | null> {
    if (isTauriApp()) {
      return tauriInvoke<UpdateInfo>('check_update');
    }
    return null;
  },

  async performUpdate(info: UpdateInfo): Promise<string> {
    if (isTauriApp()) {
      return tauriInvoke<string>('perform_update', {
        downloadUrl: info.downloadUrl,
        assetName: info.assetName,
        htmlUrl: info.htmlUrl,
      });
    }
    const target = info.downloadUrl || info.htmlUrl;
    window.open(target, '_blank', 'noopener,noreferrer');
    return target;
  },

  onUpdateAvailable(cb: (info: UpdateInfo) => void): () => void {
    if (!isTauriApp()) return () => {};
    let unlisten: (() => void) | null = null;
    let disposed = false;
    tauriListen<UpdateInfo>('app://update-available', cb).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  },

  onUpdateProgress(cb: (progress: UpdateProgress) => void): () => void {
    if (!isTauriApp()) return () => {};
    let unlisten: (() => void) | null = null;
    let disposed = false;
    tauriListen<UpdateProgress>('update://progress', cb).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  },

  onWidgetExpandedChanged(cb: (state: WidgetAnimState) => void): () => void {
    if (isTauriApp()) {
      let unlisten: (() => void) | null = null;
      let disposed = false;
      tauriListen<WidgetAnimState>('widget://expanded-changed', cb).then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      });
      return () => {
        disposed = true;
        unlisten?.();
      };
    }
    if (window.electronAPI?.onWidgetExpandedChanged) {
      return window.electronAPI.onWidgetExpandedChanged((state) => {
        if (typeof state === 'boolean') {
          cb({ expanded: state, phase: state ? 'expanded' : 'collapsed', origin: 'top right' });
        } else {
          cb(state);
        }
      });
    }
    return () => {};
  },
};
