import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { normalizeParagraphTextPreservingBreaks } from '@/lib/text';

export type SignalType = 'resonance' | 'confused' | 'debate';
export type SourceTier = 'prewarmed' | 'zhihu_search' | 'zhihu_zhida';

export interface ArticleRecord {
  id: string;
  title: string;
  author_name: string;
  author_badge: string;
  source_url: string;
  is_prewarmed: number;
  owner_key: string;
  is_ephemeral: number;
  active_readers_count: number;
  created_at: string;
}

export interface ParagraphRecord {
  id: string;
  article_id: string;
  seq_index: number;
  content: string;
  resonance_count: number;
  confused_count: number;
  debate_count: number;
}

export interface TimeCapsuleRecord {
  id: number;
  paragraph_id: string;
  signal_type: SignalType;
  content: string;
  reader_alias: string;
  is_verified_zhihu: number;
  created_at: string;
}

export interface ViewpointCacheRecord {
  paragraph_id: string;
  support_quote: string;
  support_author: string;
  counter_quote: string;
  counter_author: string;
  source_tier: SourceTier;
  updated_at: string;
}

export interface ReadingMemoryRecord {
  id: number;
  owner_key: string;
  article_id: string;
  article_title: string;
  author_name: string;
  summary_note: string;
  view_count: number;
  is_ephemeral: number;
  first_viewed_at: string;
  last_viewed_at: string;
}

export interface KanshanChatMessageRecord {
  id: number;
  owner_key: string;
  role: 'user' | 'assistant';
  content: string;
  kanshan_state: string;
  article_id: string;
  is_ephemeral: number;
  created_at: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __kanshanDb: Database.Database | undefined;
}

function resolveSqlitePath(): string {
  const raw = process.env.DATABASE_URL?.trim() || './data/kanshan.db';
  if (raw.startsWith('postgres://') || raw.startsWith('postgresql://')) {
    // Fallback to local SQLite path if DATABASE_URL points to Postgres in this SQLite build
    return path.resolve(process.cwd(), 'data', 'kanshan.db');
  }
  const cleaned = raw.startsWith('file:') ? raw.slice(5) : raw;
  return path.isAbsolute(cleaned) ? cleaned : path.resolve(process.cwd(), cleaned);
}

function initSchema(db: Database.Database): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_badge TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      is_prewarmed INTEGER NOT NULL DEFAULT 0,
      owner_key TEXT NOT NULL DEFAULT '',
      is_ephemeral INTEGER NOT NULL DEFAULT 0,
      active_readers_count INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS paragraphs (
      id TEXT PRIMARY KEY,
      article_id TEXT NOT NULL,
      seq_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      resonance_count INTEGER NOT NULL DEFAULT 0,
      confused_count INTEGER NOT NULL DEFAULT 0,
      debate_count INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS time_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paragraph_id TEXT NOT NULL,
      signal_type TEXT NOT NULL CHECK (signal_type IN ('resonance', 'confused', 'debate')),
      content TEXT NOT NULL CHECK (length(content) <= 140),
      reader_alias TEXT NOT NULL,
      is_verified_zhihu INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (paragraph_id) REFERENCES paragraphs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS zhihu_viewpoint_cache (
      paragraph_id TEXT PRIMARY KEY,
      support_quote TEXT NOT NULL,
      support_author TEXT NOT NULL,
      counter_quote TEXT NOT NULL,
      counter_author TEXT NOT NULL,
      source_tier TEXT NOT NULL CHECK (source_tier IN ('prewarmed', 'zhihu_search', 'zhihu_zhida')),
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (paragraph_id) REFERENCES paragraphs(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_paragraphs_article_seq
      ON paragraphs(article_id, seq_index);

    CREATE INDEX IF NOT EXISTS idx_capsules_paragraph_created
      ON time_capsules(paragraph_id, created_at DESC);
  `);

  const articleCols = db.prepare('PRAGMA table_info(articles)').all() as Array<{ name: string }>;
  const colNames = new Set(articleCols.map((c) => c.name));
  if (!colNames.has('owner_key')) {
    db.exec(`ALTER TABLE articles ADD COLUMN owner_key TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.has('is_ephemeral')) {
    db.exec(`ALTER TABLE articles ADD COLUMN is_ephemeral INTEGER NOT NULL DEFAULT 0`);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_articles_owner
      ON articles(is_prewarmed, owner_key, is_ephemeral);

    CREATE TABLE IF NOT EXISTS user_reading_memory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      article_id TEXT NOT NULL,
      article_title TEXT NOT NULL,
      author_name TEXT NOT NULL DEFAULT '',
      summary_note TEXT NOT NULL DEFAULT '',
      view_count INTEGER NOT NULL DEFAULT 1,
      is_ephemeral INTEGER NOT NULL DEFAULT 0,
      first_viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(owner_key, article_id)
    );

    CREATE INDEX IF NOT EXISTS idx_reading_memory_owner_recent
      ON user_reading_memory(owner_key, last_viewed_at DESC);

    CREATE TABLE IF NOT EXISTS kanshan_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      kanshan_state TEXT NOT NULL DEFAULT 'IDLE',
      article_id TEXT NOT NULL DEFAULT '',
      is_ephemeral INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_chat_owner_recent
      ON kanshan_chat_messages(owner_key, id DESC);
  `);
}

export function getDb(): Database.Database {
  if (!globalThis.__kanshanDb) {
    const dbPath = resolveSqlitePath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    initSchema(db);
    globalThis.__kanshanDb = db;
  }
  return globalThis.__kanshanDb;
}

export function normalizeParagraphText(text: string): string {
  return normalizeParagraphTextPreservingBreaks(text);
}

export function computeParagraphId(articleId: string, content: string): string {
  const normalized = normalizeParagraphText(content);
  const hash16 = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16);
  return `${articleId}_${hash16}`;
}

export function computeArticleIdFromUrlOrTitle(input: string): string {
  const normalized = input.trim().toLowerCase();
  const hash = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 12);
  return `art_${hash}`;
}

export function purgeExpiredEphemeralArticles(maxAgeHours = 2): number {
  const db = getDb();
  const safeHours = Math.max(1, Math.floor(maxAgeHours));
  const info = db
    .prepare(
      `DELETE FROM articles
       WHERE is_ephemeral = 1
         AND created_at < datetime('now', '-' || ? || ' hours')`
    )
    .run(safeHours);
  db.prepare(
    `DELETE FROM user_reading_memory
     WHERE is_ephemeral = 1
       AND last_viewed_at < datetime('now', '-' || ? || ' hours')`
  ).run(safeHours);
  db.prepare(
    `DELETE FROM kanshan_chat_messages
     WHERE is_ephemeral = 1
       AND created_at < datetime('now', '-' || ? || ' hours')`
  ).run(safeHours);
  return info.changes;
}

export function deleteEphemeralArticlesBySession(sessionId: string): number {
  const trimmed = sessionId.trim();
  if (!trimmed) return 0;
  const db = getDb();
  const demoOwner = `demo:${trimmed}`;
  const guestOwner = `guest:${trimmed}`;
  const info = db
    .prepare(
      `DELETE FROM articles
       WHERE is_ephemeral = 1
         AND owner_key IN (?, ?)`
    )
    .run(demoOwner, guestOwner);
  db.prepare(
    `DELETE FROM user_reading_memory
     WHERE is_ephemeral = 1
       AND owner_key IN (?, ?)`
  ).run(demoOwner, guestOwner);
  db.prepare(
    `DELETE FROM kanshan_chat_messages
     WHERE is_ephemeral = 1
       AND owner_key IN (?, ?)`
  ).run(demoOwner, guestOwner);
  return info.changes;
}

export function listArticles(ownerKey?: string | null): ArticleRecord[] {
  const db = getDb();
  const trimmedOwner = ownerKey?.trim();
  if (trimmedOwner) {
    return db
      .prepare(
        `SELECT id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count, created_at
         FROM articles
         WHERE is_prewarmed = 1 OR (is_prewarmed = 0 AND owner_key = ?)
         ORDER BY is_prewarmed DESC, active_readers_count DESC, created_at DESC`
      )
      .all(trimmedOwner) as ArticleRecord[];
  }

  return db
    .prepare(
      `SELECT id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count, created_at
       FROM articles
       WHERE is_prewarmed = 1
       ORDER BY active_readers_count DESC, created_at DESC`
    )
    .all() as ArticleRecord[];
}

export function getArticleWithParagraphs(articleId: string): {
  article: ArticleRecord;
  paragraphs: ParagraphRecord[];
} | null {
  const db = getDb();
  const article = db
    .prepare(
      `SELECT id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count, created_at
       FROM articles WHERE id = ?`
    )
    .get(articleId) as ArticleRecord | undefined;

  if (!article) return null;

  const paragraphs = db
    .prepare(
      `SELECT id, article_id, seq_index, content, resonance_count, confused_count, debate_count
       FROM paragraphs
       WHERE article_id = ?
       ORDER BY seq_index ASC`
    )
    .all(articleId) as ParagraphRecord[];

  return { article, paragraphs };
}

export function getArticleBySourceUrl(
  sourceUrl: string,
  ownerKey?: string | null
): {
  article: ArticleRecord;
  paragraphs: ParagraphRecord[];
} | null {
  const trimmed = sourceUrl.trim();
  if (!trimmed) return null;
  const db = getDb();
  const trimmedOwner = ownerKey?.trim();
  const article = trimmedOwner
    ? (db
        .prepare(
          `SELECT id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count, created_at
           FROM articles
           WHERE source_url = ?
             AND (is_prewarmed = 1 OR (is_prewarmed = 0 AND owner_key = ?))
           ORDER BY is_prewarmed DESC
           LIMIT 1`
        )
        .get(trimmed, trimmedOwner) as ArticleRecord | undefined)
    : (db
        .prepare(
          `SELECT id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count, created_at
           FROM articles
           WHERE source_url = ? AND is_prewarmed = 1
           LIMIT 1`
        )
        .get(trimmed) as ArticleRecord | undefined);
  if (!article) return null;
  return getArticleWithParagraphs(article.id);
}

export function getParagraphById(paragraphId: string): ParagraphRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, article_id, seq_index, content, resonance_count, confused_count, debate_count
       FROM paragraphs WHERE id = ?`
    )
    .get(paragraphId) as ParagraphRecord | undefined;
  return row ?? null;
}

export function upsertArticleWithParagraphs(input: {
  id: string;
  title: string;
  author_name: string;
  author_badge: string;
  source_url: string;
  is_prewarmed: number;
  owner_key?: string;
  is_ephemeral?: number;
  active_readers_count: number;
  paragraphs: Array<{
    content: string;
    resonance_count?: number;
    confused_count?: number;
    debate_count?: number;
  }>;
}): { article: ArticleRecord; paragraphs: ParagraphRecord[] } {
  const db = getDb();
  const ownerKey = input.owner_key?.trim() || '';
  const isEphemeral = input.is_ephemeral ? 1 : 0;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO articles (id, title, author_name, author_badge, source_url, is_prewarmed, owner_key, is_ephemeral, active_readers_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         author_name = excluded.author_name,
         author_badge = excluded.author_badge,
         source_url = excluded.source_url,
         is_prewarmed = excluded.is_prewarmed,
         owner_key = excluded.owner_key,
         is_ephemeral = excluded.is_ephemeral`
    ).run(
      input.id,
      input.title,
      input.author_name,
      input.author_badge,
      input.source_url,
      input.is_prewarmed,
      ownerKey,
      isEphemeral,
      input.active_readers_count
    );

    const insertPara = db.prepare(
      `INSERT INTO paragraphs (id, article_id, seq_index, content, resonance_count, confused_count, debate_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         seq_index = excluded.seq_index,
         content = excluded.content`
    );

    const keptIds: string[] = [];
    input.paragraphs.forEach((p, idx) => {
      const normalized = normalizeParagraphText(p.content);
      const pid = computeParagraphId(input.id, normalized);
      keptIds.push(pid);
      insertPara.run(
        pid,
        input.id,
        idx,
        normalized,
        p.resonance_count ?? 0,
        p.confused_count ?? 0,
        p.debate_count ?? 0
      );
    });

    if (keptIds.length > 0) {
      const placeholders = keptIds.map(() => '?').join(',');
      const staleParagraphs = db
        .prepare(
          `SELECT id, seq_index FROM paragraphs WHERE article_id = ? AND id NOT IN (${placeholders})`
        )
        .all(input.id, ...keptIds) as Array<{ id: string; seq_index: number }>;

      if (staleParagraphs.length > 0) {
        const moveCapsules = db.prepare(
          `UPDATE time_capsules SET paragraph_id = ? WHERE paragraph_id = ?`
        );
        for (const stale of staleParagraphs) {
          const targetIdx = Math.min(Math.max(0, stale.seq_index), keptIds.length - 1);
          const targetPid = keptIds[targetIdx];
          if (targetPid) {
            moveCapsules.run(targetPid, stale.id);
          }
        }
      }

      db.prepare(
        `DELETE FROM paragraphs WHERE article_id = ? AND id NOT IN (${placeholders})`
      ).run(input.id, ...keptIds);
    }
  });

  tx();
  return getArticleWithParagraphs(input.id)!;
}

export function adjustParagraphSignal(
  paragraphId: string,
  signalType: SignalType,
  delta: 1 | -1
): ParagraphRecord | null {
  const db = getDb();
  const columnMap: Record<SignalType, string> = {
    resonance: 'resonance_count',
    confused: 'confused_count',
    debate: 'debate_count',
  };
  const column = columnMap[signalType];
  if (!column) return null;

  const info = db
    .prepare(`UPDATE paragraphs SET ${column} = MAX(0, ${column} + ?) WHERE id = ?`)
    .run(delta, paragraphId);

  if (info.changes === 0) return null;
  return getParagraphById(paragraphId);
}

export function incrementParagraphSignal(
  paragraphId: string,
  signalType: SignalType
): ParagraphRecord | null {
  return adjustParagraphSignal(paragraphId, signalType, 1);
}

export function getCapsulesByParagraph(paragraphId: string, limit = 30): TimeCapsuleRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, paragraph_id, signal_type, content, reader_alias, is_verified_zhihu, created_at
       FROM time_capsules
       WHERE paragraph_id = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(paragraphId, limit) as TimeCapsuleRecord[];
}

export function createTimeCapsule(input: {
  paragraphId: string;
  signalType: SignalType;
  content: string;
  readerAlias: string;
  isVerifiedZhihu: boolean;
}): TimeCapsuleRecord {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO time_capsules (paragraph_id, signal_type, content, reader_alias, is_verified_zhihu)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      input.paragraphId,
      input.signalType,
      input.content,
      input.readerAlias,
      input.isVerifiedZhihu ? 1 : 0
    );

  return db
    .prepare(
      `SELECT id, paragraph_id, signal_type, content, reader_alias, is_verified_zhihu, created_at
       FROM time_capsules WHERE id = ?`
    )
    .get(result.lastInsertRowid) as TimeCapsuleRecord;
}

export function getViewpointCache(paragraphId: string): ViewpointCacheRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT paragraph_id, support_quote, support_author, counter_quote, counter_author, source_tier, updated_at
       FROM zhihu_viewpoint_cache
       WHERE paragraph_id = ?`
    )
    .get(paragraphId) as ViewpointCacheRecord | undefined;
  return row ?? null;
}

export function upsertViewpointCache(input: {
  paragraphId: string;
  supportQuote: string;
  supportAuthor: string;
  counterQuote: string;
  counterAuthor: string;
  sourceTier: SourceTier;
}): ViewpointCacheRecord {
  const db = getDb();
  db.prepare(
    `INSERT INTO zhihu_viewpoint_cache (
       paragraph_id, support_quote, support_author, counter_quote, counter_author, source_tier, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(paragraph_id) DO UPDATE SET
       support_quote = excluded.support_quote,
       support_author = excluded.support_author,
       counter_quote = excluded.counter_quote,
       counter_author = excluded.counter_author,
       source_tier = excluded.source_tier,
       updated_at = CURRENT_TIMESTAMP`
  ).run(
    input.paragraphId,
    input.supportQuote,
    input.supportAuthor,
    input.counterQuote,
    input.counterAuthor,
    input.sourceTier
  );
  return getViewpointCache(input.paragraphId)!;
}

export function getTodayZhidaCount(): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM zhihu_viewpoint_cache
       WHERE source_tier = 'zhihu_zhida'
         AND date(updated_at, 'localtime') = date('now', 'localtime')`
    )
    .get() as { cnt: number };
  return row?.cnt ?? 0;
}

export function recordUserReadingMemory(input: {
  ownerKey: string;
  articleId: string;
  articleTitle: string;
  authorName?: string;
  summaryNote?: string;
  incrementView?: boolean;
  isEphemeral: boolean;
}): ReadingMemoryRecord {
  const db = getDb();
  const ownerKey = input.ownerKey.trim();
  const articleId = input.articleId.trim();
  const articleTitle = input.articleTitle.trim().slice(0, 160);
  const authorName = (input.authorName || '').trim().slice(0, 60);
  const summaryNote = (input.summaryNote || '').trim().slice(0, 160);
  const inc = input.incrementView === false ? 0 : 1;
  const isEphemeral = input.isEphemeral ? 1 : 0;

  db.prepare(
    `INSERT INTO user_reading_memory (
       owner_key, article_id, article_title, author_name, summary_note, view_count, is_ephemeral, first_viewed_at, last_viewed_at
     )
     VALUES (?, ?, ?, ?, ?, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT(owner_key, article_id) DO UPDATE SET
       article_title = excluded.article_title,
       author_name = CASE WHEN excluded.author_name <> '' THEN excluded.author_name ELSE user_reading_memory.author_name END,
       summary_note = CASE WHEN excluded.summary_note <> '' THEN excluded.summary_note ELSE user_reading_memory.summary_note END,
       view_count = user_reading_memory.view_count + ?,
       is_ephemeral = excluded.is_ephemeral,
       last_viewed_at = CURRENT_TIMESTAMP`
  ).run(ownerKey, articleId, articleTitle, authorName, summaryNote, isEphemeral, inc);

  return db
    .prepare(
      `SELECT id, owner_key, article_id, article_title, author_name, summary_note, view_count, is_ephemeral, first_viewed_at, last_viewed_at
       FROM user_reading_memory
       WHERE owner_key = ? AND article_id = ?`
    )
    .get(ownerKey, articleId) as ReadingMemoryRecord;
}

export function listUserReadingMemory(ownerKey: string, limit = 15): ReadingMemoryRecord[] {
  const trimmed = ownerKey.trim();
  if (!trimmed) return [];
  const db = getDb();
  return db
    .prepare(
      `SELECT id, owner_key, article_id, article_title, author_name, summary_note, view_count, is_ephemeral, first_viewed_at, last_viewed_at
       FROM user_reading_memory
       WHERE owner_key = ?
       ORDER BY last_viewed_at DESC, id DESC
       LIMIT ?`
    )
    .all(trimmed, limit) as ReadingMemoryRecord[];
}

export function appendKanshanChatMessage(input: {
  ownerKey: string;
  role: 'user' | 'assistant';
  content: string;
  kanshanState?: string;
  articleId?: string;
  isEphemeral: boolean;
}): KanshanChatMessageRecord {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO kanshan_chat_messages (owner_key, role, content, kanshan_state, article_id, is_ephemeral)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.ownerKey.trim(),
      input.role,
      input.content.trim().slice(0, 1000),
      input.kanshanState || 'IDLE',
      (input.articleId || '').trim(),
      input.isEphemeral ? 1 : 0
    );

  return db
    .prepare(
      `SELECT id, owner_key, role, content, kanshan_state, article_id, is_ephemeral, created_at
       FROM kanshan_chat_messages WHERE id = ?`
    )
    .get(result.lastInsertRowid) as KanshanChatMessageRecord;
}

export function listKanshanChatMessages(
  ownerKey: string,
  limit = 20
): KanshanChatMessageRecord[] {
  const trimmed = ownerKey.trim();
  if (!trimmed) return [];
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, owner_key, role, content, kanshan_state, article_id, is_ephemeral, created_at
       FROM kanshan_chat_messages
       WHERE owner_key = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(trimmed, limit) as KanshanChatMessageRecord[];
  return rows.reverse();
}
