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

/**
 * Splits article content into readable blocks while keeping independent sections
 * separate and preserving original paragraph breaks (`\n`) inside merged short lines.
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
    rawLines.length === 1 && rawLines[0].length > 180 && !isBulletSectionLine(rawLines[0])
      ? rawLines[0]
          .split(/(?<=[。！？])/)
          .map((s) => normalizeParagraphTextPreservingBreaks(s))
          .filter(Boolean)
      : rawLines;

  const paragraphs: string[] = [];
  let buf = '';

  const flushBuf = () => {
    if (buf) {
      paragraphs.push(buf);
      buf = '';
    }
  };

  for (const unit of units) {
    if (isBulletSectionLine(unit)) {
      flushBuf();
      paragraphs.push(unit);
      continue;
    }

    if (isSectionHeadingLine(unit)) {
      flushBuf();
      buf = unit;
      continue;
    }

    if (unit.length >= 80) {
      if (buf && isSectionHeadingLine(buf) && !buf.includes('\n')) {
        paragraphs.push(`${buf}\n${unit}`);
        buf = '';
      } else {
        flushBuf();
        paragraphs.push(unit);
      }
      continue;
    }

    buf = buf ? `${buf}\n${unit}` : unit;
    if (buf.length >= 90) {
      flushBuf();
    }
  }

  if (buf) {
    if (
      paragraphs.length > 0 &&
      buf.length < 25 &&
      !isBulletSectionLine(paragraphs[paragraphs.length - 1]) &&
      !isSectionHeadingLine(buf)
    ) {
      paragraphs[paragraphs.length - 1] = `${paragraphs[paragraphs.length - 1]}\n${buf}`;
    } else {
      paragraphs.push(buf);
    }
  }

  return paragraphs.length > 0 ? paragraphs : [normalized];
}
