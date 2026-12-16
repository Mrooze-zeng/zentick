import React, { Suspense, lazy, useEffect, useState } from 'react';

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
      <div className="h-screen w-screen bg-[#0b0e14] flex items-center justify-center relative">
        <div className="fixed top-6 right-6 z-50 w-[416px] h-[700px] flex items-start justify-end">
          <Suspense fallback={null}>
            <DesktopWidget onExitWebPreview={() => setWebWidgetPreview(false)} />
          </Suspense>
        </div>
      </div>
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
