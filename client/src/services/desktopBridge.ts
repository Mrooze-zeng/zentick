export interface WidgetAnimState {
  expanded: boolean;
  phase: 'expanded' | 'collapsing' | 'collapsed';
  origin: string;
}

export interface UpdateInfo {
  hasUpdate: boolean;
  platform: 'windows' | 'android' | 'ios' | 'macos' | 'linux' | 'pwa';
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
      label?: string;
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
  isDesktop: () => isTauriApp(),
  isTauri: () => isTauriApp(),

  async openWidgetMode(): Promise<boolean> {
    if (!isTauriApp()) return false;
    return tauriInvoke<boolean>('open_widget_mode');
  },

  async openFullMode(): Promise<boolean> {
    if (!isTauriApp()) return false;
    return tauriInvoke<boolean>('open_full_mode');
  },

  async hideToTray(): Promise<boolean> {
    if (!isTauriApp()) return false;
    return tauriInvoke<boolean>('hide_to_tray');
  },

  async toggleAlwaysOnTop(): Promise<boolean> {
    if (!isTauriApp()) return false;
    return tauriInvoke<boolean>('toggle_always_on_top');
  },

  async getAlwaysOnTop(): Promise<boolean> {
    if (!isTauriApp()) return false;
    return tauriInvoke<boolean>('get_always_on_top');
  },

  async setWidgetExpanded(expanded: boolean): Promise<boolean> {
    if (!isTauriApp()) return expanded;
    return tauriInvoke<boolean>('set_widget_expanded', { expanded });
  },

  async setWidgetLocked(locked: boolean): Promise<boolean> {
    if (!isTauriApp()) return locked;
    return tauriInvoke<boolean>('set_widget_locked', { locked });
  },

  async checkUpdate(): Promise<UpdateInfo | null> {
    if (!isTauriApp()) return null;
    return tauriInvoke<UpdateInfo>('check_update');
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

  startDragging(): void {
    const win = getTauri()?.window?.getCurrentWindow?.();
    if (win?.startDragging) {
      win.startDragging().catch(() => {});
    }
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
    if (!isTauriApp()) return () => {};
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
  },
};
