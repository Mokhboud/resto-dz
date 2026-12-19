import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { parsePagination } from '../src/utils/pagination';
import { computeOverallRating } from '../src/services/reviewService';
import { setupTestDatabase, teardownTestDatabase } from './setup';
import { PostgresRateLimitStore } from '../src/middleware/postgresRateLimitStore';
import bcrypt from 'bcrypt';

describe('parsePagination', () => {
  it('uses defaults for missing or invalid values', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20 });
    expect(parsePagination({ page: 'abc', limit: '-5' })).toEqual({ page: 1, limit: 20 });
    expect(parsePagination({ page: '0' })).toEqual({ page: 1, limit: 20 });
  });

  it('caps limit', () => {
    expect(parsePagination({ limit: '100000' }).limit).toBe(100);
    expect(parsePagination({ limit: '80' }, { maxLimit: 50 }).limit).toBe(50);
  });

  it('honours a custom default', () => {
    expect(parsePagination({}, { defaultLimit: 50 }).limit).toBe(50);
  });
});

describe('computeOverallRating', () => {
  it('weights sub-ratings', () => {
    expect(computeOverallRating(5, 5, 5, 5, 5)).toBe('5.00');
    expect(computeOverallRating(1, 5, 5, 5, 5)).toBe('3.60');
  });
});

describe('Auth hardening & review updates (integration)', () => {
  let app: ReturnType<typeof createApp>;
  const email = `improve_${Date.now()}@example.com`;
  let userId: string;
  let accessToken: string;
  let refreshToken: string;
  let reviewId: string | undefined;

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Improve', lastName: 'Test', email, password: 'StrongPass123!' })
      .expect(201);
    userId = res.body.data.user.id;
    accessToken = res.body.data.tokens.accessToken;
    refreshToken = res.body.data.tokens.refreshToken;
    await AppDataSource.query(`UPDATE users SET email_verified = true WHERE id = $1`, [userId]);
  });

  afterAll(async () => {
    if (reviewId) await AppDataSource.query(`DELETE FROM reviews WHERE id = $1`, [reviewId]);
    await AppDataSource.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await teardownTestDatabase();
  });

  it('exchanges a refresh token for a working access token, once', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(200);
    const tokens = res.body.data.tokens;
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).not.toBe(refreshToken);

    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);

    // Rotation: the old refresh token is consumed
    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401);
    refreshToken = tokens.refreshToken;
  });

  it('logout revokes the refresh token', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'StrongPass123!' })
      .expect(200);
    const sessionToken = login.body.data.tokens.refreshToken;

    await request(app).post('/api/auth/logout').send({ refreshToken: sessionToken }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken: sessionToken }).expect(401);
  });

  it('stores refresh tokens hashed, never in clear', async () => {
    const rows = await AppDataSource.query(
      `SELECT token_hash FROM refresh_tokens WHERE user_id = $1`,
      [userId]
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r: any) => r.token_hash)).not.toContain(refreshToken);
  });

  it('records the signed-in user in visit logs', async () => {
    const [{ exists }] = await AppDataSource.query(`SELECT to_regclass('visit_logs') IS NOT NULL AS exists`);
    if (!exists) return; // migration 014 not applied on this database

    await request(app).get('/api/categories').set('Authorization', `Bearer ${accessToken}`).expect(200);
    // The insert is fire-and-forget: poll briefly
    let rows: any[] = [];
    for (let i = 0; i < 20 && rows.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 100));
      rows = await AppDataSource.query(
        `SELECT id FROM visit_logs WHERE user_id = $1 AND path = '/api/categories'`,
        [userId]
      );
    }
    expect(rows.length).toBeGreaterThan(0);
  });

  it('does not HTML-escape passwords, and upgrades legacy escaped hashes on login', async () => {
    // Simulate an account created when the sanitizer escaped "<" to "&lt;"
    const legacyHash = await bcrypt.hash('Legacy&lt;Pass1!', 4);
    await AppDataSource.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [legacyHash, userId]);

    await request(app).post('/api/auth/login').send({ email, password: 'Legacy<Pass1!' }).expect(200);

    const [row] = await AppDataSource.query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
    expect(await bcrypt.compare('Legacy<Pass1!', row.password_hash)).toBe(true);

    // Restore the password used by the other tests
    await AppDataSource.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      await bcrypt.hash('StrongPass123!', 4),
      userId,
    ]);
  });

  it('password reset revokes every session', async () => {
    await AppDataSource.query(
      `UPDATE users SET reset_password_token = 'reset-test-token',
                        reset_password_expires = CURRENT_TIMESTAMP + interval '1 hour'
       WHERE id = $1`,
      [userId]
    );
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'StrongPass123!' })
      .expect(200);

    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'reset-test-token', newPassword: 'NewStrongPass456!' })
      .expect(200);

    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: login.body.data.tokens.refreshToken })
      .expect(401);

    // Fresh session for the remaining tests
    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'NewStrongPass456!' })
      .expect(200);
    accessToken = relogin.body.data.tokens.accessToken;
    refreshToken = relogin.body.data.tokens.refreshToken;
  });

  it('rejects an access token used as a refresh token', async () => {
    await request(app).post('/api/auth/refresh').send({ refreshToken: accessToken }).expect(401);
  });

  it('rejects a refresh token used as an access token', async () => {
    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${refreshToken}`).expect(401);
  });

  it('caps the restaurant list limit', async () => {
    const res = await request(app).get('/api/restaurants?limit=100000&page=abc').expect(200);
    expect(res.body.pagination.limit).toBe(100);
    expect(res.body.pagination.page).toBe(1);
  });

  it('recomputes overall_rating from the new values when a review is edited', async () => {
    const [restaurant] = await AppDataSource.query(
      `SELECT id FROM restaurants WHERE status = 'ACTIVE' AND deleted_at IS NULL LIMIT 1`
    );
    if (!restaurant) return; // no data seeded

    const created = await request(app)
      .post(`/api/restaurants/${restaurant.id}/reviews`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ rating: 5 })
      .expect(201);
    reviewId = created.body.data.id;
    expect(Number(created.body.data.overall_rating)).toBe(5);

    // `rating` together with a specific sub-rating used to fail with a 500
    const updated = await request(app)
      .put(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ rating: 2, foodRating: 1 })
      .expect(200);

    expect(Number(updated.body.data.food_rating)).toBe(1);
    expect(Number(updated.body.data.service_rating)).toBe(2);
    expect(updated.body.data.overall_rating).toBe(computeOverallRating(1, 2, 2, 2, 2));
  });

  it('stores user text exactly as typed (no HTML-escaping on input)', async () => {
    const res = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ firstName: 'Bob <3 & Co' })
      .expect(200);
    expect(res.body.data.first_name).toBe('Bob <3 & Co');

    const [row] = await AppDataSource.query(`SELECT first_name FROM users WHERE id = $1`, [userId]);
    expect(row.first_name).toBe('Bob <3 & Co');
  });

  it('rejects tokens of a suspended account immediately', async () => {
    await AppDataSource.query(`UPDATE users SET status = 'SUSPENDED' WHERE id = $1`, [userId]);
    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(401);
    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401);
  });
});

describe('PostgresRateLimitStore', () => {
  const store = new PostgresRateLimitStore(`test-${Date.now()}:`);

  beforeAll(async () => {
    await setupTestDatabase();
    store.init({ windowMs: 60_000 } as any);
  });

  afterAll(async () => {
    await store.resetKey('k');
    await teardownTestDatabase();
  });

  it('counts hits within a window, decrements and resets', async () => {
    expect((await store.increment('k')).totalHits).toBe(1);
    const second = await store.increment('k');
    expect(second.totalHits).toBe(2);
    expect(second.resetTime!.getTime()).toBeGreaterThan(Date.now());

    await store.decrement('k');
    expect((await store.increment('k')).totalHits).toBe(2);

    await store.resetKey('k');
    expect((await store.increment('k')).totalHits).toBe(1);
  });
});
