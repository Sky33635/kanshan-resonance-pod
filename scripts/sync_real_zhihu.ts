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
  type SourceTier,
} from '../src/lib/db';
import {
  fetchZhihuQuota,
  getZhihuAccessSecret,
  searchZhihuContent,
  stripEmTags,
  type ZhihuSearchItem,
} from '../src/lib/zhihu';

export interface RealZhihuSeedArticle {
  id: string;
  title: string;
  author_name: string;
  author_badge: string;
  source_url: string;
  active_readers_count: number;
  paragraphs: Array<{
    content: string;
    resonance_count: number;
    confused_count: number;
    debate_count: number;
    support_quote: string;
    support_author: string;
    counter_quote: string;
    counter_author: string;
    source_tier: SourceTier;
    capsules: Array<{
      signal_type: SignalType;
      content: string;
      reader_alias: string;
      is_verified_zhihu: boolean;
    }>;
  }>;
}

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
  '有哪些让你瞬间清醒的道理',
  '哪些瞬间让你觉得读书很有用',
  '为什么很多人越长大越安静',
  '有哪些温柔又治愈的瞬间',
  '保持独立思考最重要的一点是什么',
];

function splitIntoReadableParagraphs(text: string): string[] {
  const clean = stripEmTags(text);
  if (!clean) return [];

  const rawLines = clean
    .split(/\r?\n+/)
    .map((l) => normalizeParagraphText(l))
    .filter(Boolean);

  const units =
    rawLines.length > 1
      ? rawLines
      : clean
          .split(/(?<=[。！？])/)
          .map((s) => normalizeParagraphText(s))
          .filter(Boolean);

  const paragraphs: string[] = [];
  let buf = '';

  for (const unit of units) {
    if (unit.length >= 80) {
      if (buf) {
        paragraphs.push(buf);
        buf = '';
      }
      paragraphs.push(unit);
      continue;
    }

    buf = buf ? `${buf} ${unit}` : unit;
    if (buf.length >= 90) {
      paragraphs.push(buf);
      buf = '';
    }
  }

  if (buf) {
    if (paragraphs.length > 0 && buf.length < 25) {
      paragraphs[paragraphs.length - 1] = `${paragraphs[paragraphs.length - 1]} ${buf}`;
    } else {
      paragraphs.push(buf);
    }
  }

  return paragraphs.length > 0 ? paragraphs : [clean];
}

function isCompleteShortAnswer(text: string): boolean {
  const trimmed = stripEmTags(text).trim();
  const len = Array.from(trimmed).length;
  if (len < 160 || len > 780) return false;
  if (trimmed.endsWith('...') || trimmed.endsWith('…')) return false;
  if (!/[。！？？”」)]$/.test(trimmed)) return false;

  if (/^(\.\.\.|…|[2-9][\.、]|[二三四五六七八九十]+、)/.test(trimmed)) {
    return false;
  }
  const continuationOpeners = [
    '就是',
    '但是',
    '不过',
    '而且',
    '然后',
    '于是',
    '因此',
    '所以',
    '不满足于',
    '这时候',
    '否则',
  ];
  if (continuationOpeners.some((prefix) => trimmed.startsWith(prefix))) {
    return false;
  }
  return true;
}

function pickBestCandidate(
  items: ZhihuSearchItem[],
  usedIds: Set<string>
): ZhihuSearchItem | null {
  const valid = items
    .filter((item) => item.ContentID && !usedIds.has(item.ContentID))
    .filter((item) => item.Url && item.Url.includes('zhihu.com'))
    .filter((item) => item.ContentText && Array.from(stripEmTags(item.ContentText)).length >= 160);

  // Strongly prefer genuinely complete short answers (160-780 chars, clean start & end) + >= 2 real comments
  const ranked = valid.sort((a, b) => {
    const aComplete = isCompleteShortAnswer(a.ContentText) ? 1 : 0;
    const bComplete = isCompleteShortAnswer(b.ContentText) ? 1 : 0;
    if (aComplete !== bComplete) return bComplete - aComplete;

    const aHasComments = (a.CommentInfoList?.length ?? 0) >= 2 ? 1 : 0;
    const bHasComments = (b.CommentInfoList?.length ?? 0) >= 2 ? 1 : 0;
    if (aHasComments !== bHasComments) return bHasComments - aHasComments;

    const aShort = Array.from(stripEmTags(a.ContentText)).length <= 850 ? 1 : 0;
    const bShort = Array.from(stripEmTags(b.ContentText)).length <= 850 ? 1 : 0;
    if (aShort !== bShort) return bShort - aShort;

    return (b.VoteUpCount || 0) - (a.VoteUpCount || 0);
  });

  return (
    ranked[0] ??
    items.find((i) => i.ContentID && !usedIds.has(i.ContentID) && i.Url && i.ContentText) ??
    null
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  loadEnvLocalIfPresent();
  const accessSecret = getZhihuAccessSecret();

  if (!accessSecret) {
    console.error('[sync:zhihu] 未检测到 ZHIHU_ACCESS_SECRET（或 ZHIHU_API_KEY）。');
    process.exit(1);
  }

  console.log('[sync:zhihu] 正在校验开放平台凭证与今日额度...');
  const quotas = await fetchZhihuQuota(['zhihu_search', 'hot_list', 'zhida_openai'], accessSecret);
  for (const q of quotas) {
    console.log(
      `  - ${q.APIName} (${q.APIID}): 剩余 ${q.RemainingQuota} / ${q.TotalQuota}`
    );
  }

  const usedIds = new Set<string>();
  const realArticles: RealZhihuSeedArticle[] = [];

  for (const topic of TOPICS) {
    if (realArticles.length >= 5) break;

    await sleep(1500);
    const items = await searchZhihuContent(topic, 10, accessSecret);
    const chosen = pickBestCandidate(items, usedIds);
    if (!chosen) {
      console.warn(`[sync:zhihu] 主题「${topic}」未检索到合适长文，跳过`);
      continue;
    }
    usedIds.add(chosen.ContentID);

    const articleId = `zhihu_real_${chosen.ContentID}`;
    const paraTexts = splitIntoReadableParagraphs(chosen.ContentText);

    const postComments = (chosen.CommentInfoList ?? [])
      .map((c) => stripEmTags(c.Content || ''))
      .filter((c) => c.length >= 6);

    const peerAnswers = items
      .filter((it) => it.ContentID !== chosen.ContentID && it.ContentText)
      .map((it) => ({
        quote: stripEmTags(it.ContentText).slice(0, 125),
        author: `${it.AuthorName || '知乎答主'} · ${it.VoteUpCount || 0} 赞同`,
      }));

    const paragraphs: RealZhihuSeedArticle['paragraphs'] = paraTexts.map((content, idx) => {
      const comment1 = postComments[idx % Math.max(1, postComments.length)];
      const comment2 = postComments[(idx + 1) % Math.max(1, postComments.length)];

      const quote1 =
        comment1?.slice(0, 125) ||
        peerAnswers[0]?.quote ||
        `${paraTexts[0].slice(0, 110)}`;
      const author1 = comment1
        ? `原帖评论区 · 来自《${chosen.Title.slice(0, 16)}》`
        : peerAnswers[0]?.author || `${chosen.AuthorName || '知乎答主'} · 知乎原帖`;

      const quote2 =
        (comment2 && comment2 !== comment1 ? comment2.slice(0, 125) : '') ||
        peerAnswers[1]?.quote ||
        peerAnswers[0]?.quote ||
        `原帖精选 · ${chosen.Title.slice(0, 80)}`;
      const author2 =
        comment2 && comment2 !== comment1
          ? `原帖评论区 · 来自《${chosen.Title.slice(0, 16)}》`
          : peerAnswers[1]?.author || peerAnswers[0]?.author || '知乎同题答主';

      const capsules: RealZhihuSeedArticle['paragraphs'][number]['capsules'] = [];
      if (postComments[idx]) {
        capsules.push({
          signal_type: idx % 3 === 1 ? 'debate' : 'resonance',
          content: Array.from(postComments[idx]).slice(0, 138).join(''),
          reader_alias: '原帖精选评论',
          is_verified_zhihu: true,
        });
      }

      return {
        content,
        resonance_count: Math.max(1, Math.round((chosen.VoteUpCount || 15) / (8 + idx))),
        confused_count: 0,
        debate_count: 0,
        support_quote: quote1,
        support_author: author1,
        counter_quote: quote2,
        counter_author: author2,
        source_tier: 'zhihu_search',
        capsules,
      };
    });

    realArticles.push({
      id: articleId,
      title: chosen.Title || topic,
      author_name: chosen.AuthorName || '知乎答主',
      author_badge: chosen.AuthorBadgeText || `${chosen.VoteUpCount || 0} 赞同`,
      source_url: chosen.Url,
      active_readers_count: Math.max(10, chosen.VoteUpCount || 10),
      paragraphs,
    });
  }

  if (realArticles.length === 0) {
    throw new Error('未能从知乎搜索接口获取到任何有效文章');
  }

  const outJsonPath = path.resolve(process.cwd(), 'scripts', 'real_zhihu_articles.json');
  fs.writeFileSync(outJsonPath, JSON.stringify(realArticles, null, 2), 'utf8');

  // Sync into local SQLite immediately
  const db = getDb();
  db.exec(`DELETE FROM articles WHERE id LIKE 'zhihu_demo_%';`);

  for (const art of realArticles) {
    const { paragraphs: savedParas } = upsertArticleWithParagraphs({
      id: art.id,
      title: art.title,
      author_name: art.author_name,
      author_badge: art.author_badge,
      source_url: art.source_url,
      is_prewarmed: 1,
      active_readers_count: art.active_readers_count,
      paragraphs: art.paragraphs.map((p) => ({
        content: p.content,
        resonance_count: p.resonance_count,
        confused_count: p.confused_count,
        debate_count: p.debate_count,
      })),
    });

    for (const p of savedParas) {
      db.prepare('DELETE FROM time_capsules WHERE paragraph_id = ?').run(p.id);
    }

    art.paragraphs.forEach((pInput) => {
      const pid = computeParagraphId(art.id, pInput.content);
      upsertViewpointCache({
        paragraphId: pid,
        supportQuote: pInput.support_quote,
        supportAuthor: pInput.support_author,
        counterQuote: pInput.counter_quote,
        counterAuthor: pInput.counter_author,
        sourceTier: pInput.source_tier,
      });

      for (const cap of pInput.capsules) {
        createTimeCapsule({
          paragraphId: pid,
          signalType: cap.signal_type,
          content: cap.content,
          readerAlias: cap.reader_alias,
          isVerifiedZhihu: cap.is_verified_zhihu,
        });
      }
    });
  }

  console.log('================================================');
  console.log(`[sync:zhihu] 成功写入 ${realArticles.length} 篇真实知乎原帖到 scripts/real_zhihu_articles.json 与本地数据库：`);
  for (const a of realArticles) {
    const capCount = a.paragraphs.reduce((acc, p) => acc + p.capsules.length, 0);
    console.log(`- 《${a.title}》 (${a.author_name})`);
    console.log(`  原文: ${a.source_url}`);
    console.log(`  段落: ${a.paragraphs.length} | 原帖真实评论胶囊: ${capCount}`);
  }
  console.log('================================================');
}

main().catch((err) => {
  console.error('[sync:zhihu] 同步失败：', err);
  process.exit(1);
});
