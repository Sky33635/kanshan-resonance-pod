'use client';

import React from 'react';
import { AlertCircle, LogIn, ShieldCheck, X } from 'lucide-react';

interface ZhihuAuthPromptModalProps {
  isOpen: boolean;
  authorName?: string | null;
  oauthConfigured: boolean;
  isAuthorizing?: boolean;
  errorMessage?: string | null;
  onAuthorize: () => void;
  onDemoAuthorize: () => void;
  onClose: () => void;
}

export default function ZhihuAuthPromptModal({
  isOpen,
  authorName,
  oauthConfigured,
  isAuthorizing = false,
  errorMessage,
  onAuthorize,
  onDemoAuthorize,
  onClose,
}: ZhihuAuthPromptModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs dark:bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0066FF] dark:bg-[#0066FF]/20 dark:text-sky-400">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">需要授权知乎账号</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {authorName
            ? `关注答主「${authorName}」前，请先授权登录你的知乎账号。授权完成后将同步关注状态。`
            : '授权知乎账号后，即可关注答主并在时间胶囊中展示知乎认证身份。'}
        </p>

        {!oauthConfigured && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              当前环境尚未配置知乎 OAuth 凭证（ZHIHU_OAUTH_APP_ID / ZHIHU_OAUTH_APP_KEY），暂无法跳转真实知乎授权页；你可先使用演示授权体验完整关注流程。
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
            {errorMessage}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isAuthorizing}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            暂不授权
          </button>

          {oauthConfigured ? (
            <button
              type="button"
              onClick={onAuthorize}
              disabled={isAuthorizing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#005CE6] active:scale-95 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              前往知乎授权
            </button>
          ) : (
            <button
              type="button"
              onClick={onDemoAuthorize}
              disabled={isAuthorizing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#005CE6] active:scale-95 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              {isAuthorizing ? '授权中…' : '演示授权并继续'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
