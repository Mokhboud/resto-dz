import { DataSource, EntityManager } from 'typeorm';

/**
 * Idempotent schema additions applied at startup.
 *
 * Production has no migration step in its deploy (the Docker image just runs
 * `node dist/server.js`), so small additive changes live here and use
 * IF NOT EXISTS: safe to run on every boot, on any environment.
 */
export async function ensureSchema(dataSource: DataSource): Promise<void> {
  // Serialize concurrent boots (several instances, parallel test workers):
  // CREATE ... IF NOT EXISTS is not race-safe in Postgres on its own.
  await dataSource.transaction(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('resto_dz_ensure_schema'))`);
    await applySchema(db);
  });
}

async function applySchema(db: EntityManager): Promise<void> {
  // One row per issued refresh token (stored hashed), so sessions can be
  // revoked on logout and on password reset.
  await db.query(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash varchar(64) NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at ON refresh_tokens(expires_at)`);

  // Shown as a badge: UNVERIFIED, CLAIMED (has an owner) or VERIFIED
  await db.query(
    `ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS verification_status varchar(20) DEFAULT 'UNVERIFIED'`
  );

  // Language of the email that answers an ownership request
  await db.query(`ALTER TABLE restaurant_claims ADD COLUMN IF NOT EXISTS language varchar(5)`);

  // Restaurant menus
  await db.query(`
    CREATE TABLE IF NOT EXISTS menu_categories (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE,
      name varchar(100) NOT NULL,
      name_ar varchar(100),
      display_order int DEFAULT 0,
      is_active boolean DEFAULT true,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP,
      updated_at timestamp DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE,
      category_id uuid REFERENCES menu_categories(id) ON DELETE CASCADE,
      name varchar(200) NOT NULL,
      name_ar varchar(200),
      description text,
      description_ar text,
      price decimal(10,2),
      image_url varchar(500),
      is_available boolean DEFAULT true,
      is_popular boolean DEFAULT false,
      is_spicy boolean DEFAULT false,
      is_vegetarian boolean DEFAULT false,
      display_order int DEFAULT 0,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP,
      updated_at timestamp DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_menu_categories_restaurant ON menu_categories(restaurant_id)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items(restaurant_id)`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id)`);

  // Shared rate-limit counters, so limits survive restarts and deploys
  await db.query(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      key varchar(255) PRIMARY KEY,
      hits integer NOT NULL,
      reset_at timestamptz NOT NULL
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON rate_limits(reset_at)`);

  // Reports of restaurants and reviews (the first databases were made without migrations)
  await db.query(`
    CREATE TABLE IF NOT EXISTS reports (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      reporter_id uuid REFERENCES users(id) ON DELETE SET NULL,
      target_type varchar(20) NOT NULL,
      target_id uuid NOT NULL,
      reason varchar(100) NOT NULL,
      description text,
      status varchar(20) DEFAULT 'PENDING',
      reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at timestamp,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP,
      updated_at timestamp DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(target_type, target_id, status)`);
  // The right phone, address or place that a visitor gives with a report
  await db.query(`ALTER TABLE reports ADD COLUMN IF NOT EXISTS suggestion jsonb`);
  // Set when staff confirm a phone number, so it is shown even on records whose old details were not checked
  await db.query(`ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS phone_checked_at timestamp`);

  // The owner's answer under a review, one per review
  await db.query(`
    CREATE TABLE IF NOT EXISTS review_responses (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      review_id uuid NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      response text NOT NULL,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP,
      updated_at timestamp DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_review_responses_review ON review_responses(review_id)`);

  await ensureSearch(db);
}

/**
 * Search. Each restaurant keeps in `search_text` everything a visitor may type to find it,
 * written the same way as the search (see naklou_search_text), so a search doesn't rebuild
 * it for every restaurant. Triggers keep it up to date.
 * After changing naklou_restaurant_search_text, set search_text to NULL to rebuild it.
 */
async function ensureSearch(db: EntityManager): Promise<void> {
  // Small letters, no accents, some Arabic letters written one way, no Arabic vowel marks
  // or apostrophes: the same text typed in different ways then matches.
  // translate() leaves out the characters that have no partner in the second list.
  await db.query(`
    CREATE OR REPLACE FUNCTION naklou_search_text(value text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
      SELECT translate(lower(coalesce(value, '')),
        'àáâãäåèéêëìíîïòóôõöùúûüçñ-أإآٱةى'
          || E'\\u064B\\u064C\\u064D\\u064E\\u064F\\u0650\\u0651\\u0652\\u0640\\u2019''',
        'aaaaaaeeeeiiiiooooouuuucn اااا' || 'هي')
    $fn$
  `);

  await db.query(`ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS search_text text`);

  // Names, address, description, wilaya and kinds of food of one restaurant
  await db.query(`
    CREATE OR REPLACE FUNCTION naklou_restaurant_search_text(r restaurants) RETURNS text
    LANGUAGE sql STABLE AS $fn$
      SELECT naklou_search_text(concat_ws(' ',
        r.name, r.name_fr, r.name_ar, r.address, r.description,
        (SELECT concat_ws(' ', w.name_fr, w.name_ar, w.name_en) FROM wilayas w WHERE w.id = r.wilaya_id),
        (SELECT string_agg(concat_ws(' ', c.name_fr, c.name_ar, c.name_en), ' ')
           FROM restaurant_categories rc JOIN categories c ON c.id = rc.category_id WHERE rc.restaurant_id = r.id),
        (SELECT string_agg(concat_ws(' ', cu.name_fr, cu.name_ar, cu.name_en), ' ')
           FROM restaurant_cuisines rcu JOIN cuisines cu ON cu.id = rcu.cuisine_id WHERE rcu.restaurant_id = r.id)
      ))
    $fn$
  `);
  await db.query(`
    CREATE OR REPLACE FUNCTION naklou_fill_search_text() RETURNS trigger
    LANGUAGE plpgsql AS $fn$
    BEGIN
      NEW.search_text := naklou_restaurant_search_text(NEW);
      RETURN NEW;
    END
    $fn$
  `);
  // Setting search_text to anything, NULL included, rebuilds it
  await db.query(`DROP TRIGGER IF EXISTS restaurants_search_text ON restaurants`);
  await db.query(`
    CREATE TRIGGER restaurants_search_text
    BEFORE INSERT OR UPDATE OF name, name_fr, name_ar, address, description, wilaya_id, search_text
    ON restaurants FOR EACH ROW EXECUTE FUNCTION naklou_fill_search_text()
  `);

  // A kind of food added to or removed from a restaurant
  await db.query(`
    CREATE OR REPLACE FUNCTION naklou_refresh_search_text() RETURNS trigger
    LANGUAGE plpgsql AS $fn$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        UPDATE restaurants SET search_text = NULL WHERE id = OLD.restaurant_id;
      END IF;
      IF TG_OP <> 'DELETE' THEN
        UPDATE restaurants SET search_text = NULL WHERE id = NEW.restaurant_id;
      END IF;
      RETURN NULL;
    END
    $fn$
  `);
  for (const table of ['restaurant_categories', 'restaurant_cuisines']) {
    await db.query(`DROP TRIGGER IF EXISTS ${table}_search_text ON ${table}`);
    await db.query(`
      CREATE TRIGGER ${table}_search_text
      AFTER INSERT OR UPDATE OR DELETE ON ${table}
      FOR EACH ROW EXECUTE FUNCTION naklou_refresh_search_text()
    `);
  }

  // Restaurants from before this column, and after a change of naklou_restaurant_search_text
  await db.query(`UPDATE restaurants SET search_text = NULL WHERE search_text IS NULL`);

  // Search with small spelling mistakes, and fast. Optional: without the extension,
  // search still works, only slower and without spelling mistakes.
  await db.query(`SAVEPOINT search_typos`);
  try {
    await db.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await db.query(
      `CREATE INDEX IF NOT EXISTS idx_restaurants_search_text ON restaurants USING gin (search_text gin_trgm_ops)`
    );
    await db.query(`RELEASE SAVEPOINT search_typos`);
  } catch {
    await db.query(`ROLLBACK TO SAVEPOINT search_typos`);
  }
}
