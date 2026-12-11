import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { parsePagination } from '../src/utils/pagination';
import { computeOverallRating } from '../src/services/reviewService';
import { setupTestDatabase, teardownTestDatabase } from './setup';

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
  });

  afterAll(async () => {
    if (reviewId) await AppDataSource.query(`DELETE FROM reviews WHERE id = $1`, [reviewId]);
    await AppDataSource.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await teardownTestDatabase();
  });

  it('exchanges a refresh token for a working access token', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(200);
    const tokens = res.body.data.tokens;
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeDefined();

    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);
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

  it('rejects tokens of a suspended account immediately', async () => {
    await AppDataSource.query(`UPDATE users SET status = 'SUSPENDED' WHERE id = $1`, [userId]);
    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(401);
    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401);
  });
});
