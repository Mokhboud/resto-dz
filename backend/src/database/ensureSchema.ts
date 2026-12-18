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
}
