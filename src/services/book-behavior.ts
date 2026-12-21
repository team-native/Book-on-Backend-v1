import { randomUUID } from "node:crypto";
import { pool } from "../db/pool";
import { RowDataPacket } from "../db/types";

export type SearchSource = "ORGANIC" | "POPULAR" | "RECOMMENDATION";
type BehaviorSource = SearchSource | "DIRECT";
type BehaviorType = "VIEW" | "FAVORITE";

export const recordBookSearch = async (userId: number | undefined, keyword: string, source: SearchSource) => {
  if (!userId) return undefined;

  const [recent] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM book_search_sessions
     WHERE user_id = ? AND keyword = ? AND source = ?
       AND datetime(created_at) >= datetime('now', '-10 seconds')
     ORDER BY created_at DESC LIMIT 1`,
    [userId, keyword, source]
  );
  if (recent[0]) return String(recent[0].id);

  const id = randomUUID();
  await pool.query(
    "INSERT INTO book_search_sessions (id, user_id, keyword, source) VALUES (?, ?, ?, ?)",
    [id, userId, keyword, source]
  );
  return id;
};

export const recordBookBehavior = async (
  userId: number | undefined,
  bookId: number,
  type: BehaviorType,
  searchSessionId?: string
) => {
  if (!userId) return;
  const [sessions] = searchSessionId
    ? await pool.query<RowDataPacket[]>(
      "SELECT source FROM book_search_sessions WHERE id = ? AND user_id = ?",
      [searchSessionId, userId]
    )
    : [[] as RowDataPacket[], []];
  const source = (sessions[0]?.source as BehaviorSource | undefined) ?? "DIRECT";
  const [recent] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM book_behavior_events
     WHERE user_id = ? AND book_id = ? AND event_type = ?
       AND source = ?
       AND datetime(created_at) >= datetime('now', '-10 seconds')
     LIMIT 1`,
    [userId, bookId, type, source]
  );
  if (recent.length) return;

  await pool.query(
    `INSERT INTO book_behavior_events (user_id, book_id, search_session_id, event_type, source)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, bookId, sessions[0] ? searchSessionId : null, type, source]
  );
};

export const cleanupExpiredBookBehavior = async () => {
  await pool.query("DELETE FROM book_behavior_events WHERE datetime(created_at) < datetime('now', '-7 days')");
  await pool.query("DELETE FROM book_search_sessions WHERE datetime(created_at) < datetime('now', '-7 days')");
};

let cleanupTimer: NodeJS.Timeout | undefined;
export const startBookBehaviorCleanup = () => {
  const run = () => {
    void cleanupExpiredBookBehavior().catch((error) => console.error("Failed to clean expired book behavior data.", error));
  };
  run();
  cleanupTimer = setInterval(run, 60 * 60 * 1000);
};

export const getPopularSearchKeywords = async (limit: number) => {
  await cleanupExpiredBookBehavior();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT s.keyword, COUNT(DISTINCT s.user_id) AS searchCount
     FROM book_search_sessions s
     WHERE s.source = 'ORGANIC'
       AND s.user_id IS NOT NULL
       AND datetime(s.created_at) >= datetime('now', '-7 days')
       AND EXISTS (
         SELECT 1 FROM book_behavior_events e
         WHERE e.search_session_id = s.id
           AND e.source = 'ORGANIC'
           AND datetime(e.created_at) >= datetime('now', '-7 days')
       )
     GROUP BY lower(trim(s.keyword))
     ORDER BY searchCount DESC, s.keyword ASC
     LIMIT ?`,
    [limit]
  );
  return rows.map((row) => ({ keyword: String(row.keyword), searchCount: Number(row.searchCount) }));
};

export const getPersonalizedBookRecommendations = async (userId: number, limit: number) => {
  await cleanupExpiredBookBehavior();
  const [categories] = await pool.query<RowDataPacket[]>(
    `SELECT c.id AS categoryId, c.name AS categoryName,
       SUM(CASE WHEN e.event_type = 'VIEW' THEN 1 ELSE 0 END) +
       SUM(CASE WHEN e.event_type = 'FAVORITE' THEN 5 ELSE 0 END) AS score
     FROM book_behavior_events e
     JOIN books b ON b.id = e.book_id
     JOIN categories c ON c.id = b.category_id
     WHERE e.user_id = ? AND e.source = 'ORGANIC'
       AND datetime(e.created_at) >= datetime('now', '-30 days')
     GROUP BY c.id, c.name
     ORDER BY score DESC, c.name ASC
     LIMIT 3`,
    [userId]
  );

  if (!categories.length) {
    return { strategy: "POPULAR_KEYWORDS", categories: [], items: [], popularKeywords: await getPopularSearchKeywords(limit) };
  }

  const categoryIds = categories.map((category) => Number(category.categoryId));
  const placeholders = categoryIds.map(() => "?").join(", ");
  const [items] = await pool.query<RowDataPacket[]>(
    `SELECT b.id AS bookId, b.title, b.author, b.publisher,
       b.library_number AS libraryNumber, c.id AS categoryId, c.name AS categoryName,
       COUNT(DISTINCT f.user_id) AS favoriteCount
     FROM books b
     JOIN categories c ON c.id = b.category_id
     LEFT JOIN favorites f ON f.book_id = b.id
     WHERE b.category_id IN (${placeholders})
       AND NOT EXISTS (
         SELECT 1 FROM book_behavior_events e
         WHERE e.user_id = ? AND e.book_id = b.id AND e.event_type = 'VIEW'
       )
     GROUP BY b.id
     ORDER BY CASE b.category_id ${categoryIds.map((id, index) => `WHEN ${id} THEN ${index}`).join(" ")} ELSE 99 END,
       favoriteCount DESC, b.title ASC
     LIMIT ?`,
    [...categoryIds, userId, limit]
  );

  return {
    strategy: "CATEGORY_BEHAVIOR_30_DAYS",
    categories: categories.map((category) => ({
      categoryId: Number(category.categoryId),
      categoryName: String(category.categoryName),
      score: Number(category.score)
    })),
    items: items.map((item) => ({
      ...item,
      bookId: Number(item.bookId),
      categoryId: Number(item.categoryId),
      favoriteCount: Number(item.favoriteCount)
    })),
    popularKeywords: []
  };
};
