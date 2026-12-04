const BULLET_SECTION_RE = /^[・•●▪▫◆◇★☆🔹🔸▶️➤➢➣]\s*/;

const SECTION_HEADING_RE =
  /^(?:(?:⭐️|⭐|✨)\s*第[一二三四五六七八九十百\d]+[\u4e00-\u9fa5]{0,4}[:：、，,\s]|第[一二三四五六七八九十百\d]+(?:[个条点步节章课招]|(?:个)?(?:道理|理由|原因|方面|阶段|原则|方法|习惯|建议|要点|问题|件事))[:：、，,\s]|第[一二三四五六七八九十百\d]+[\u4e00-\u9fa5]{0,4}[:：、]|(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十\d]+）|\([一二三四五六七八九十\d]+\)|\d+[、.）)])|^#{1,6}\s+)/;

/**
 * Normalizes whitespace within each line while preserving explicit `\n` paragraph breaks.
 */
export function normalizeParagraphTextPreservingBreaks(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function isBulletSectionLine(line: string): boolean {
  return BULLET_SECTION_RE.test(line.trim());
}

export function isSectionHeadingLine(line: string): boolean {
  return SECTION_HEADING_RE.test(line.trim());
}

/**
 * Restores line breaks where earlier ingestion flattened newlines into single spaces.
 * Keeps mid-sentence spaces (e.g. "5 6天", "AI 老师") intact.
 */
export function restoreFlattenedLineBreaks(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+(?=・)/g, '\n')
    .replace(/[ \t]+(?=(?:⭐️|⭐))/g, '\n')
    .replace(/([。！？：？”」!?:])[ \t]+(?=\S)/g, '$1\n');
}

const HEADING_SECTION_MAX = 320;
const HEADING_SPLIT_MIN = 240;
const PROSE_MIN_FLUSH = 140;
const PROSE_TARGET_MAX = 225;
const BULLET_MIN_FLUSH = 120;
const BULLET_TARGET_MAX = 200;
const BULLET_MAX_ITEMS = 3;
const BULLET_MIN_ITEMS_LEN = 100;

/**
 * Splits article content into readable, content-grouped blocks while keeping
 * titled sections cohesive and preserving original paragraph breaks (`\n`).
 */
export function splitIntoSectionAwareParagraphs(
  text: string,
  options?: { restoreFlattenedSpaces?: boolean }
): string[] {
  const prepared = options?.restoreFlattenedSpaces
    ? restoreFlattenedLineBreaks(text)
    : text;

  const normalized = normalizeParagraphTextPreservingBreaks(prepared);
  if (!normalized) return [];

  const rawLines = normalized.split('\n').filter(Boolean);

  const units =
    rawLines.length === 1 && rawLines[0].length > 260 && !isBulletSectionLine(rawLines[0])
      ? rawLines[0]
          .split(/(?<=[。！？])/)
          .map((s) => normalizeParagraphTextPreservingBreaks(s))
          .filter(Boolean)
      : rawLines;

  const paragraphs: string[] = [];
  let buf = '';
  let mode: 'none' | 'heading' | 'prose' | 'bullet' = 'none';
  let bulletCount = 0;

  const flushBuf = () => {
    if (buf) {
      paragraphs.push(buf);
      buf = '';
      mode = 'none';
      bulletCount = 0;
    }
  };

  for (const unit of units) {
    if (isBulletSectionLine(unit)) {
      if (mode !== 'bullet') {
        flushBuf();
        mode = 'bullet';
        buf = unit;
        bulletCount = 1;
        continue;
      }

      const shouldFlushBullets =
        (bulletCount >= BULLET_MAX_ITEMS && buf.length >= BULLET_MIN_ITEMS_LEN) ||
        (buf.length >= BULLET_MIN_FLUSH && buf.length + 1 + unit.length > BULLET_TARGET_MAX);

      if (shouldFlushBullets) {
        flushBuf();
        mode = 'bullet';
        buf = unit;
        bulletCount = 1;
      } else {
        buf = `${buf}\n${unit}`;
        bulletCount += 1;
      }
      continue;
    }

    if (isSectionHeadingLine(unit)) {
      flushBuf();
      mode = 'heading';
      buf = unit;
      continue;
    }

    if (mode === 'bullet') {
      flushBuf();
    }

    if (mode === 'heading') {
      if (buf.length < HEADING_SPLIT_MIN || buf.length + 1 + unit.length <= HEADING_SECTION_MAX) {
        buf = `${buf}\n${unit}`;
        continue;
      }
      flushBuf();
    }

    if (!buf) {
      if (unit.length >= PROSE_TARGET_MAX) {
        paragraphs.push(unit);
      } else {
        buf = unit;
        mode = 'prose';
      }
      continue;
    }

    if (
      unit.length >= PROSE_TARGET_MAX ||
      (buf.length >= PROSE_MIN_FLUSH && buf.length + 1 + unit.length > PROSE_TARGET_MAX)
    ) {
      flushBuf();
      if (unit.length >= PROSE_TARGET_MAX) {
        paragraphs.push(unit);
      } else {
        buf = unit;
        mode = 'prose';
      }
    } else {
      buf = `${buf}\n${unit}`;
    }
  }

  flushBuf();

  if (paragraphs.length > 1) {
    const last = paragraphs[paragraphs.length - 1];
    const prev = paragraphs[paragraphs.length - 2];
    const sameBulletType = isBulletSectionLine(last) === isBulletSectionLine(prev);
    const shouldMergeTrailing =
      !isSectionHeadingLine(last) &&
      sameBulletType &&
      prev.length + 1 + last.length <= HEADING_SECTION_MAX &&
      ((paragraphs.length > 3 && last.length < 85) || last.length < 25);

    if (shouldMergeTrailing) {
      paragraphs[paragraphs.length - 2] = `${prev}\n${last}`;
      paragraphs.pop();
    }
  }

  return paragraphs.length > 0 ? paragraphs : [normalized];
}

export function isZhihuInternalUrl(url?: string | null): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'zhihu.com' || host.endsWith('.zhihu.com');
  } catch {
    return false;
  }
}

export function extractZhihuUrlIds(url?: string | null): {
  questionId?: string;
  answerId?: string;
  articleId?: string;
} {
  if (!isZhihuInternalUrl(url)) return {};
  const raw = url!.trim();
  const qMatch = raw.match(/\/question\/(\d+)/i);
  const aMatch = raw.match(/\/answer\/(\d+)/i);
  const pMatch = raw.match(/\/p\/(\d+)/i);
  return {
    questionId: qMatch?.[1],
    answerId: aMatch?.[1],
    articleId: pMatch?.[1],
  };
}
