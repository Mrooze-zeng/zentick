import React, { Suspense, lazy, useEffect, useState } from 'react';
import { isTauriApp } from './services/desktopBridge';

const DesktopWidget = lazy(() =>
  import('./components/DesktopWidget').then((m) => ({ default: m.DesktopWidget }))
);
const FullTerminal = lazy(() =>
  import('./components/FullTerminal').then((m) => ({ default: m.FullTerminal }))
);
const MobileTerminal = lazy(() =>
  import('./components/MobileTerminal').then((m) => ({ default: m.MobileTerminal }))
);

function isWidgetWindow(): boolean {
  const injected = (window as unknown as { __ZENTICK_MODE__?: string }).__ZENTICK_MODE__;
  if (injected === 'widget') return true;
  if (injected === 'full' || injected === 'mobile') return false;
  const tauriLabel = (
    window as unknown as {
      __TAURI__?: { window?: { getCurrentWindow?: () => { label?: string } } };
    }
  ).__TAURI__?.window?.getCurrentWindow?.()?.label;
  if (tauriLabel === 'widget') return true;
  return new URLSearchParams(window.location.search).get('mode') === 'widget';
}

function isMobileMode(): boolean {
  const injected = (window as unknown as { __ZENTICK_MODE__?: string }).__ZENTICK_MODE__;
  if (injected === 'mobile') return true;
  if (injected === 'widget') return false;
  return window.innerWidth < 768;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen bg-[#0b0e14] text-rose-300 p-4 text-xs overflow-auto">
          <div className="font-bold mb-1">ZenTick 界面加载异常</div>
          <pre className="whitespace-pre-wrap text-slate-300">{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const [webWidgetPreview, setWebWidgetPreview] = useState(false);
  const [mobileLayout, setMobileLayout] = useState<boolean>(isMobileMode);

  useEffect(() => {
    const onResize = () => setMobileLayout(isMobileMode());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (isWidgetWindow()) {
    if (!isTauriApp()) {
      return (
        <AppErrorBoundary>
          <div className="h-screen w-screen bg-[#0b0e14] relative overflow-hidden">
            <div className="fixed top-6 right-6 z-50 flex items-start justify-end">
              <Suspense fallback={null}>
                <DesktopWidget />
              </Suspense>
            </div>
          </div>
        </AppErrorBoundary>
      );
    }
    return (
      <AppErrorBoundary>
        <Suspense fallback={null}>
          <DesktopWidget />
        </Suspense>
      </AppErrorBoundary>
    );
  }

  if (mobileLayout) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<div className="h-screen w-screen bg-[#0b0e14]" />}>
          <MobileTerminal />
        </Suspense>
      </AppErrorBoundary>
    );
  }

  if (webWidgetPreview) {
    return (
      <AppErrorBoundary>
        <div className="h-screen w-screen bg-[#0b0e14] flex flex-col items-center justify-center gap-3 relative overflow-hidden select-none">
          <div className="text-center space-y-1.5 px-6">
            <div className="text-sm font-semibold text-slate-200">
              悬浮小组件预览模式
            </div>
            <p className="text-xs text-slate-400">
              鼠标悬停或点击右上角圆弧胶囊即可展开实时行情，移开自动收起
            </p>
          </div>
          <button
            onClick={() => setWebWidgetPreview(false)}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#182032] hover:bg-[#222d45] border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          >
            返回完整看盘终端
          </button>

          <div className="fixed top-6 right-6 z-50 flex items-start justify-end">
            <Suspense fallback={null}>
              <DesktopWidget onExitWebPreview={() => setWebWidgetPreview(false)} />
            </Suspense>
          </div>
        </div>
      </AppErrorBoundary>
    );
  }

  return (
    <AppErrorBoundary>
      <Suspense fallback={<div className="h-screen w-screen bg-[#0b0e14]" />}>
        <FullTerminal onOpenWebWidgetPreview={() => setWebWidgetPreview(true)} />
      </Suspense>
    </AppErrorBoundary>
  );
};

export default App;
