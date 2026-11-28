import fs from 'fs';
import path from 'path';
import {
  computeParagraphId,
  createTimeCapsule,
  getDb,
  normalizeParagraphText,
  upsertArticleWithParagraphs,
  upsertViewpointCache,
  type SignalType,
} from '../src/lib/db';
import {
  getZhihuAccessSecret,
  searchZhihuContent,
  stripEmTags,
  type ZhihuSearchItem,
} from '../src/lib/zhihu';

function loadEnvLocalIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

const TOPICS = [
  '深度阅读 碎片化阅读 思考',
  '大城市 年轻人 孤独感',
  '算法推荐 信息茧房 独立思考',
  'AI 时代 读书 还有意义吗',
  '人机交互 AI 陪伴 产品设计',
];

function splitIntoReadableParagraphs(text: string): string[] {
  const clean = stripEmTags(text);
  const rawLines = clean
    .split(/\r?\n+/)
    .map((l) => normalizeParagraphText(l))
    .filter((l) => l.length >= 20);

  if (rawLines.length >= 3) {
    return rawLines.slice(0, 6);
  }

  // If the Zhihu search snippet has fewer newline breaks, split by Chinese sentence boundaries
  const sentences = clean
    .split(/(?<=[。！？])/)
    .map((s) => normalizeParagraphText(s))
    .filter(Boolean);

  const grouped: string[] = [];
  let buf = '';
  for (const s of sentences) {
    buf += s;
    if (buf.length >= 70) {
      grouped.push(buf);
      buf = '';
    }
  }
  if (buf.length >= 15) {
    grouped.push(buf);
  }

  return grouped.length > 0 ? grouped.slice(0, 6) : [clean];
}

function pickBestCandidate(
  items: ZhihuSearchItem[],
  usedIds: Set<string>
): ZhihuSearchItem | null {
  const candidates = items
    .filter((item) => item.ContentID && !usedIds.has(item.ContentID))
    .filter((item) => item.Url && item.ContentText && item.ContentText.length >= 120)
    .sort((a, b) => (b.VoteUpCount || 0) - (a.VoteUpCount || 0));

  return candidates[0] ?? items.find((i) => i.ContentID && !usedIds.has(i.ContentID)) ?? null;
}

async function main(): Promise<void> {
  loadEnvLocalIfPresent();
  const accessSecret = getZhihuAccessSecret();

  if (!accessSecret) {
    console.error('================================================');
    console.error('[sync:zhihu] 未检测到 ZHIHU_ACCESS_SECRET（或 ZHIHU_API_KEY）！');
    console.error('请先打开 https://developer.zhihu.com/profile 登录并申请 Access Secret，');
    console.error('然后将其写入 .env.local 后再运行本脚本。');
    console.error('================================================');
    process.exit(1);
  }

  const db = getDb();
  const usedIds = new Set<string>();
  const syncedArticles: Array<{
    id: string;
    title: string;
    author: string;
    url: string;
    paragraphsCount: number;
    commentsCount: number;
  }> = [];

  // Remove synthetic offline demo articles so only real Zhihu posts remain
  db.exec(`DELETE FROM articles WHERE id LIKE 'zhihu_demo_%';`);

  for (const topic of TOPICS) {
    const items = await searchZhihuContent(topic, 8, accessSecret);
    const chosen = pickBestCandidate(items, usedIds);
    if (!chosen) {
      console.warn(`[sync:zhihu] 主题「${topic}」未检索到合适长文，跳过`);
      continue;
    }
    usedIds.add(chosen.ContentID);

    const articleId = `zhihu_real_${chosen.ContentID}`;
    const paragraphs = splitIntoReadableParagraphs(chosen.ContentText);

    const { paragraphs: savedParas } = upsertArticleWithParagraphs({
      id: articleId,
      title: chosen.Title || topic,
      author_name: chosen.AuthorName || '知乎答主',
      author_badge: chosen.AuthorBadgeText || `${chosen.VoteUpCount || 0} 赞同`,
      source_url: chosen.Url,
      is_prewarmed: 1,
      active_readers_count: Math.max(10, chosen.VoteUpCount || 10),
      paragraphs: paragraphs.map((content) => ({
        content,
        resonance_count: Math.max(1, Math.round((chosen.VoteUpCount || 20) / 10)),
        confused_count: 0,
        debate_count: 0,
      })),
    });

    // Clear existing capsules for this article so re-running stays clean
    for (const p of savedParas) {
      db.prepare('DELETE FROM time_capsules WHERE paragraph_id = ?').run(p.id);
    }

    // Collect real comments from this post first, then real co-answers in the same search batch
    const postComments = (chosen.CommentInfoList ?? [])
      .map((c) => stripEmTags(c.Content || ''))
      .filter((c) => c.length >= 6);

    const peerAnswers = items
      .filter((it) => it.ContentID !== chosen.ContentID && it.ContentText)
      .map((it) => ({
        quote: stripEmTags(it.ContentText).slice(0, 120),
        author: `${it.AuthorName || '知乎答主'} · ${it.VoteUpCount || 0} 赞同`,
      }));

    let seededCapsules = 0;
    savedParas.forEach((para, idx) => {
      const pid = computeParagraphId(articleId, para.content);

      const comment1 = postComments[idx % Math.max(1, postComments.length)];
      const comment2 = postComments[(idx + 1) % Math.max(1, postComments.length)];

      const quote1 =
        comment1?.slice(0, 120) ||
        peerAnswers[0]?.quote ||
        `原帖精选（${chosen.VoteUpCount} 赞同）：${para.content.slice(0, 100)}`;
      const author1 = comment1
        ? `原帖评论区 · 来自《${chosen.Title.slice(0, 14)}》`
        : peerAnswers[0]?.author || `${chosen.AuthorName} · 知乎原帖`;

      const quote2 =
        (comment2 && comment2 !== comment1 ? comment2.slice(0, 120) : '') ||
        peerAnswers[1]?.quote ||
        peerAnswers[0]?.quote ||
        `同题高赞补充：${chosen.Title.slice(0, 80)}`;
      const author2 =
        comment2 && comment2 !== comment1
          ? `原帖评论区 · 来自《${chosen.Title.slice(0, 14)}》`
          : peerAnswers[1]?.author || peerAnswers[0]?.author || '知乎同题答主';

      upsertViewpointCache({
        paragraphId: pid,
        supportQuote: quote1,
        supportAuthor: author1,
        counterQuote: quote2,
        counterAuthor: author2,
        sourceTier: 'zhihu_search',
      });

      if (postComments[idx]) {
        const capText = Array.from(postComments[idx]).slice(0, 138).join('');
        const signalType: SignalType = idx % 3 === 1 ? 'debate' : 'resonance';
        createTimeCapsule({
          paragraphId: pid,
          signalType,
          content: capText,
          readerAlias: '原帖精选评论',
          isVerifiedZhihu: true,
        });
        seededCapsules += 1;
      }
    });

    syncedArticles.push({
      id: articleId,
      title: chosen.Title,
      author: chosen.AuthorName || '知乎答主',
      url: chosen.Url,
      paragraphsCount: savedParas.length,
      commentsCount: seededCapsules,
    });
  }

  console.log('================================================');
  console.log(`[sync:zhihu] 已同步 ${syncedArticles.length} 篇真实知乎原帖！`);
  for (const a of syncedArticles) {
    console.log(`- 《${a.title}》 (${a.author})`);
    console.log(`  原文: ${a.url}`);
    console.log(`  段落: ${a.paragraphsCount} | 原帖评论胶囊: ${a.commentsCount}`);
  }
  console.log('================================================');
}

main().catch((err) => {
  console.error('[sync:zhihu] 同步失败：', err);
  process.exit(1);
});
