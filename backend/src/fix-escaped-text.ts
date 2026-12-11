import { DataSource } from 'typeorm';
import { scriptDatabaseUrl, scriptSsl } from './config/scriptDatabase';

/**
 * One-off repair: until the input sanitizer was removed, "<" and ">" in user
 * text were saved as "&lt;" and "&gt;" (so "Great <3" showed as "Great &lt;3").
 * This turns them back into the real characters.
 *
 * Dry run (default) only counts affected rows:
 *   DATABASE_URL=... npx ts-node src/fix-escaped-text.ts
 * Apply the fix (one transaction):
 *   DATABASE_URL=... APPLY=yes npx ts-node src/fix-escaped-text.ts
 */

// Columns that hold text typed by users. Credentials, URLs, slugs and emails are left alone.
const USER_TEXT_COLUMNS: Record<string, string[]> = {
  users: ['first_name', 'last_name'],
  restaurants: ['name', 'description', 'address'],
  reviews: ['comment'],
  review_responses: ['response'],
  restaurant_claims: ['notes'],
  reports: ['reason', 'description'],
  feedback: ['message'],
  menu_categories: ['name', 'name_ar'],
  menu_items: ['name', 'name_ar', 'description'],
  restaurant_photos: ['caption'],
  notifications: ['title', 'message'],
};

const ds = new DataSource({
  type: 'postgres',
  url: scriptDatabaseUrl(),
  ssl: scriptSsl(),
});

const run = async () => {
  const apply = process.env.APPLY === 'yes';
  await ds.initialize();

  try {
    await ds.transaction(async (db) => {
      for (const [table, columns] of Object.entries(USER_TEXT_COLUMNS)) {
        for (const column of columns) {
          // Skip tables/columns this database doesn't have
          const [{ present }] = await db.query(
            `SELECT EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
             ) AS present`,
            [table, column]
          );
          if (!present) continue;

          const match = `"${column}" LIKE '%&lt;%' OR "${column}" LIKE '%&gt;%'`;
          const [{ count }] = await db.query(`SELECT COUNT(*)::int AS count FROM "${table}" WHERE ${match}`);
          if (count === 0) continue;

          console.log(`${table}.${column}: ${count} row(s)`);
          if (apply) {
            await db.query(
              `UPDATE "${table}"
               SET "${column}" = replace(replace("${column}", '&lt;', '<'), '&gt;', '>')
               WHERE ${match}`
            );
          }
        }
      }
    });
    console.log(apply ? 'Done: rows updated.' : 'Dry run: nothing changed. Re-run with APPLY=yes to fix.');
  } finally {
    await ds.destroy();
  }
};

run().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
