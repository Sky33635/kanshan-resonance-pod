'use client';

import React, { useState } from 'react';
import { FileText, Sparkles, X } from 'lucide-react';
import type { ArticleRecord, ParagraphRecord } from '@/lib/db';

interface ArticleImportModalProps {
  isOpen: boolean;
  demoMode: boolean;
  sessionId: string;
  authMode: 'zhihu' | 'demo' | 'guest';
  onClose: () => void;
  onParsed: (
    article: ArticleRecord,
    paragraphs: ParagraphRecord[],
    meta?: { extractedCommentsCount?: number; isZhihuLink?: boolean }
  ) => void;
}

const SAMPLE_ARTICLE = {
  url: 'https://www.zhihu.com/question/660000099/answer/350000099',
  title: '当我们在深夜读一篇长回答时，我们究竟在寻找什么？',
  author_name: '夜读观察室',
  author_badge: '阅读心理学 · 自定义测试文章',
  raw_content: `短视频把一切信息切成了 15 秒的刺激碎片，但人类大脑深处依然保留着对长文本叙事的渴望。只是现代人太累了，面对三千字长文时常常还没读完第一屏就失去了耐心。

如果阅读不再是一场孤零零的单机跋涉，而是在每一段拐角处都能看到前人留下的微弱信号灯：有人在这里拍案叫绝，有人在这里打了个问号，也有人留下了反驳的注脚——整篇文章就突然有了立体感。

真正好的 AI 伴读不是抢着帮你总结中心思想，而是在你停下来思考的那十秒钟里，默默把跨越时空的同频声音推到你手边。`,
};

export default function ArticleImportModal({
  isOpen,
  demoMode,
  sessionId,
  authMode,
  onClose,
  onParsed,
}: ArticleImportModalProps) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  function fillSample() {
    setUrl(SAMPLE_ARTICLE.url);
    setTitle(SAMPLE_ARTICLE.title);
    setAuthorName(SAMPLE_ARTICLE.author_name);
    setRawContent(SAMPLE_ARTICLE.raw_content);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/article/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          title,
          author_name: authorName,
          raw_content: rawContent,
          demoMode,
          sessionId,
        }),
      });
      const data = (await res.json()) as {
        article?: ArticleRecord;
        paragraphs?: ParagraphRecord[];
        extractedCommentsCount?: number;
        isZhihuLink?: boolean;
        error?: string;
      };

      if (!res.ok || !data.article || !data.paragraphs) {
        setError(data.error || '解析失败，请检查输入内容');
        return;
      }

      onParsed(data.article, data.paragraphs, {
        extractedCommentsCount: data.extractedCommentsCount,
        isZhihuLink: data.isZhihuLink,
      });
      onClose();
    } catch {
      setError('网络请求失败，请确认本地服务已启动');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs dark:bg-slate-950/70">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#0066FF] dark:text-sky-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">导入新长文共读</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={`mb-4 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            authMode === 'zhihu'
              ? 'border-blue-200 bg-[#EBF3FF]/70 text-slate-700 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-slate-200'
              : 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          {authMode === 'zhihu' &&
            '私密保存：导入的文章仅保存在你的知乎账号下，其他用户不可见。'}
          {authMode === 'demo' &&
            '演示账号提示：导入的文章仅本次访问可见，退出网站或退出登录后不会保存。'}
          {authMode === 'guest' &&
            '访客临时导入：文章仅本次访问可见，退出网站后不会保存；授权正式知乎账号可私密保存。'}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                知乎文章 / 回答链接（选填）
              </label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.zhihu.com/question/..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <p className="mt-1 text-[11px] leading-snug text-slate-400 dark:text-slate-500">
                填入知乎站内链接将自动提取站内评论并开启「同频胶囊 & 观点」；留空或导入站外文章则专注伴读，不显示该板块。
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                答主名称（选填）
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="例如：知乎盐选作者"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              文章标题（选填，留空将自动截取首段）
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="输入文章标题"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                文章正文（按空行自动分段）
              </label>
              <button
                type="button"
                onClick={fillSample}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0066FF] hover:underline dark:text-sky-400"
              >
                <Sparkles className="h-3 w-3" />
                一键填入示范长文
              </button>
            </div>
            <textarea
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              rows={7}
              placeholder="在此粘贴任意长文正文，每段之间用空行分隔…"
              className="w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-[#0066FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#005CE6] disabled:opacity-50"
            >
              {isSubmitting ? '导入中…' : '立即导入并开始共读'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
