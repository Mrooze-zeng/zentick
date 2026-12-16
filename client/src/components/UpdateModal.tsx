import React from 'react';
import { ArrowUpCircle, ExternalLink, RefreshCw, X } from 'lucide-react';
import { UpdateInfo, UpdateProgress } from '../services/desktopBridge';

interface UpdateModalProps {
  open: boolean;
  info: UpdateInfo | null;
  checking: boolean;
  updating: boolean;
  progress: UpdateProgress | null;
  error: string | null;
  onClose: () => void;
  onStartUpdate: () => void;
  onRecheck: () => void;
  onDismiss: () => void;
}

function formatMB(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  info,
  checking,
  updating,
  progress,
  error,
  onClose,
  onStartUpdate,
  onRecheck,
  onDismiss,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-md rounded-xl bg-[#111827] border border-slate-700/90 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-4 py-3 bg-[#151e30] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowUpCircle className="w-4 h-4 text-sky-400" />
            <span className="text-sm font-bold">软件更新 · ZenTick</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 text-xs">
          {checking && (
            <div className="py-6 flex items-center justify-center gap-2 text-slate-400">
              <RefreshCw className="w-4 h-4 animate-spin text-sky-400" />
              <span>正在检查 GitHub Releases 最新版本...</span>
            </div>
          )}

          {!checking && error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300">
              {error}
            </div>
          )}

          {!checking && info && (
            <>
              <div className="flex items-center justify-between bg-[#0b0f18] rounded-lg px-3 py-2.5 border border-slate-800 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">当前版本</div>
                  <div className="text-sm font-semibold text-slate-200">v{info.currentVersion}</div>
                </div>
                <span className="text-slate-600">→</span>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">最新版本</div>
                  <div
                    className={`text-sm font-bold ${
                      info.hasUpdate ? 'text-emerald-400' : 'text-sky-400'
                    }`}
                  >
                    v{info.latestVersion}
                  </div>
                </div>
              </div>

              {info.hasUpdate ? (
                <>
                  <div className="text-slate-300 font-medium">
                    发现新版本 <span className="text-emerald-400">{info.releaseName || `v${info.latestVersion}`}</span>
                    {info.assetName && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                        {info.assetName}
                      </span>
                    )}
                  </div>

                  {info.releaseNotes && (
                    <div className="max-h-40 overflow-y-auto rounded-lg bg-[#0b0f18] border border-slate-800 p-2.5 text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {info.releaseNotes}
                    </div>
                  )}

                  {updating && progress && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
                        <span>
                          {progress.stage === 'launching' ? '下载完成，正在启动更新程序...' : '正在下载更新包...'}
                        </span>
                        <span>
                          {progress.percent}% ({formatMB(progress.downloaded)}
                          {progress.total > 0 ? ` / ${formatMB(progress.total)}` : ''})
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-200"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-3 text-center space-y-2">
                  <div className="text-emerald-400 font-medium">
                    {info.platform === 'pwa'
                      ? '当前网页版（PWA）已是最新，随发布自动同步。'
                      : '当前已是最新版本，无需更新。'}
                  </div>
                  {info.platform === 'pwa' && info.downloadUrl && info.assetName && (
                    <a
                      href={info.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>下载本平台客户端（{info.assetName}）</span>
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#0e1422] border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={onRecheck}
              disabled={checking || updating}
              className="h-7 px-2.5 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-50 cursor-pointer flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
              <span>重新检查</span>
            </button>
            {info?.htmlUrl && (
              <a
                href={info.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="h-7 px-2.5 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Release 页</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            {info?.hasUpdate && !updating && (
              <button
                onClick={() => {
                  onDismiss();
                  onClose();
                }}
                className="h-7 px-2.5 rounded-md text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                暂不提示
              </button>
            )}
            {info?.hasUpdate && (
              <button
                onClick={onStartUpdate}
                disabled={updating}
                className="h-7 px-3.5 rounded-md text-xs font-semibold bg-gradient-to-r from-sky-500 to-emerald-500 hover:opacity-95 text-white disabled:opacity-50 cursor-pointer"
              >
                {updating ? '更新中...' : '立即更新'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
