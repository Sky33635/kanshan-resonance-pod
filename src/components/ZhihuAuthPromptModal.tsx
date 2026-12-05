'use client';

import React from 'react';
import { LogIn, ShieldCheck, UserCheck, X } from 'lucide-react';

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
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              账号登录与体验授权
            </h2>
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
            ? `关注答主「${authorName}」需要登录体验账号。登录后可完整使用答主关注、时间胶囊身份标识以及个人文章导入隔离功能。`
            : '登录后可完整体验答主关注、时间胶囊身份标识、个人导入文章与阅读记忆隔离功能。'}
        </p>

        <div className="mt-4 rounded-xl border border-blue-100 bg-[#EBF3FF]/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-slate-200">
          <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#0066FF] dark:text-sky-300">
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>内置沙箱测试账号（评审专用）</span>
          </div>
          <div className="space-y-1 text-slate-600 dark:text-slate-300">
            <div>
              账号标识：<code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">kanshan_judge</code>（昵称：<span className="font-medium text-slate-800 dark:text-slate-100">看山体验官</span>）
            </div>
            <div>
              隐私与隔离说明：独立沙箱测试账号，不含任何真实用户数据；导入文章、对话记录与阅读记忆仅限当前会话可见，退出登录或关闭浏览器后自动清理。
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
            {errorMessage}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isAuthorizing}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            暂不登录
          </button>

          <button
            type="button"
            onClick={onDemoAuthorize}
            disabled={isAuthorizing}
            className={
              oauthConfigured
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#0066FF]/40 hover:text-[#0066FF] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:text-sky-300'
                : 'inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#005CE6] active:scale-95 disabled:opacity-50'
            }
          >
            <LogIn className="h-3.5 w-3.5" />
            {isAuthorizing ? '登录中…' : '使用测试账号一键登录'}
          </button>

          {oauthConfigured && (
            <button
              type="button"
              onClick={onAuthorize}
              disabled={isAuthorizing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#005CE6] active:scale-95 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              前往知乎 OAuth 授权
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
