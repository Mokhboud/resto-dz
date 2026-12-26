import { AppDataSource } from '../config/database';

/** At most this many words are used, so a long text can't make a slow query */
const MAX_WORDS = 6;
/** Shorter words must match exactly: with a typo allowed they would match almost anything */
const MIN_TYPO_LENGTH = 4;

// Found once: a database without the pg_trgm extension still searches, only without typos
let trigrams: Promise<boolean> | undefined;
export const typosAvailable = () =>
  (trigrams ??= AppDataSource.query(`SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'`)
    .then((rows: unknown[]) => rows.length > 0)
    .catch(() => false));

const escapeLike = (word: string) => word.replace(/[\\%_]/g, (char) => `\\${char}`);

export const searchWords = (search: string) =>
  search.split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);

/**
 * SQL that keeps the restaurants (as `r`) matching every word, with the query parameters
 * it uses, numbered from $firstIndex. r.search_text has the names, address, description,
 * wilaya and kinds of food of the restaurant, written like naklou_search_text writes
 * the words (see ensureSchema). With `typos`, words of 4 letters or more may have
 * a small spelling mistake: only after typosAvailable() said yes.
 */
export async function searchCondition(words: string[], firstIndex: number, typos: boolean) {
  // Written like search_text first: given finished words, the database can use the index
  const written: string[] = (
    await AppDataSource.query(`SELECT array_agg(naklou_search_text(word) ORDER BY n) AS words FROM unnest($1::text[]) WITH ORDINALITY AS t(word, n)`, [words])
  )[0].words;
  const params: string[] = [];
  const next = (value: string) => {
    params.push(value);
    return `$${firstIndex + params.length - 1}`;
  };
  const parts = written.map((word) => {
    const like = `r.search_text LIKE ${next(`%${escapeLike(word)}%`)}`;
    if (!typos || [...word].length < MIN_TYPO_LENGTH) return `(${like})`;
    return `(${like} OR ${next(word)} <% r.search_text)`;
  });
  return { sql: parts.join(' AND '), params };
}

/** 1 when the whole text is in the restaurant's name, so those come first */
export const nameMatch = (index: number) =>
  `(naklou_search_text(concat_ws(' ', r.name, r.name_fr, r.name_ar)) LIKE '%' || naklou_search_text($${index}) || '%')::int`;
