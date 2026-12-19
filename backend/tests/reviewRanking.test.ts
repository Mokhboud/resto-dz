import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { rankingConfig } from '../src/config/ranking';
import { setupTestDatabase, teardownTestDatabase } from './setup';
import { AuthService } from '../src/services/authService';

/** Who may write a review, which reviews count, and who enters the ranking */
describe('Reviews and ranking', () => {
  let app: ReturnType<typeof createApp>;
  const stamp = Date.now();
  const users: { id: string; token: string }[] = [];
  const restaurantIds: string[] = [];
  let cuisineId: string;

  const addUser = async (verified = true) => {
    const email = `rank_${stamp}_${users.length}@example.com`;
    const [user] = await AppDataSource.query(
      `INSERT INTO users (first_name, last_name, email, password_hash, status, email_verified)
       VALUES ('Rank', 'Test', $1, 'x', 'ACTIVE', $2) RETURNING id`,
      [email, verified]
    );
    users.push({ id: user.id, token: (new AuthService() as any).generateAccessToken(user.id, email) });
  };

  // All in one cuisine made for this test, so other data cannot change the ranking
  const addRestaurant = async (status = 'ACTIVE') => {
    const slug = `rank-test-${stamp}-${restaurantIds.length}`;
    const [{ id }] = await AppDataSource.query(
      `INSERT INTO restaurants (name, slug, status) VALUES ($1, $1, $2) RETURNING id`,
      [slug, status]
    );
    restaurantIds.push(id);
    await AppDataSource.query(`INSERT INTO restaurant_cuisines (restaurant_id, cuisine_id) VALUES ($1, $2)`, [id, cuisineId]);
    return id as string;
  };

  const review = (user: number, restaurantId: string, rating: number) =>
    request(app)
      .post(`/api/restaurants/${restaurantId}/reviews`)
      .set('Authorization', `Bearer ${users[user].token}`)
      .send({ rating });

  const ranking = async (query = '') =>
    (await request(app).get(`/api/restaurants/ranking?cuisine_id=${cuisineId}${query}`).expect(200)).body;

  const details = async (id: string) => (await request(app).get(`/api/restaurants/${id}`).expect(200)).body.data;

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    [{ id: cuisineId }] = await AppDataSource.query(
      `INSERT INTO cuisines (name_fr, name_ar, name_en) VALUES ($1, $1, $1) RETURNING id`,
      [`Rank test ${stamp}`]
    );
    for (let i = 0; i < 4; i++) await addUser();
    await addUser(false);
  });

  afterAll(async () => {
    await AppDataSource.query(`DELETE FROM restaurants WHERE id = ANY($1)`, [restaurantIds]);
    await AppDataSource.query(`DELETE FROM cuisines WHERE id = $1`, [cuisineId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = ANY($1)`, [users.map((u) => u.id)]);
    await teardownTestDatabase();
  });

  it('refuses a review until the email address is confirmed', async () => {
    const id = await addRestaurant();
    const refused = await review(4, id, 5).expect(403);
    expect(refused.body.errorCode).toBe('EMAIL_NOT_VERIFIED');

    await AppDataSource.query(`UPDATE users SET email_verified = true WHERE id = $1`, [users[4].id]);
    await review(4, id, 5).expect(201);
  });

  it('accepts one review per person, also when two arrive together', async () => {
    const id = await addRestaurant();
    const answers = await Promise.all([review(0, id, 5), review(0, id, 5)]);
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
  });

  it('refuses a review of a restaurant that is not online', async () => {
    await review(0, await addRestaurant('PENDING'), 5).expect(404);
  });

  it('ranks only restaurants with enough reviews, best first, without overlap', async () => {
    expect(rankingConfig.MIN_REVIEWS_TO_RANK).toBe(3);
    const bad = await addRestaurant();
    const good = await addRestaurant();
    const oneBadReview = await addRestaurant();
    const unrated = await addRestaurant();
    for (const user of [0, 1, 2]) {
      await review(user, bad, 1).expect(201);
      await review(user, good, 5).expect(201);
    }
    await review(0, oneBadReview, 1).expect(201);

    const { data, pagination } = await ranking();
    const ids = data.map((r: any) => r.id);
    expect(ids).toEqual([good, bad]);
    expect(ids).not.toContain(oneBadReview);
    expect(ids).not.toContain(unrated);
    expect(pagination.total).toBe(2);

    const second = await ranking('&limit=1&page=2');
    expect(second.data.map((r: any) => [r.id, Number(r.rank)])).toEqual([[bad, 2]]);
  });

  it('does not count reviews by suspended accounts, by the owner, or hidden ones', async () => {
    const id = await addRestaurant();
    const reviewIds: string[] = [];
    for (const [user, rating] of [[0, 5], [1, 5], [2, 5], [3, 1]]) {
      reviewIds.push((await review(user, id, rating).expect(201)).body.data.id);
    }
    expect(Number((await details(id)).avg_rating)).toBe(4);

    await AppDataSource.query(`UPDATE users SET status = 'SUSPENDED' WHERE id = $1`, [users[3].id]);
    let shown = await details(id);
    expect([Number(shown.avg_rating), Number(shown.review_count)]).toEqual([5, 3]);
    const list = (await request(app).get(`/api/restaurants/${id}/reviews`).expect(200)).body;
    expect([list.data.length, list.pagination.total]).toEqual([3, 3]);

    // Reviewed first, owner later: 2 reviews left, so out of the ranking too
    expect((await ranking()).data.map((r: any) => r.id)).toContain(id);
    await AppDataSource.query(`UPDATE restaurants SET owner_id = $1 WHERE id = $2`, [users[0].id, id]);
    expect(Number((await details(id)).review_count)).toBe(2);
    expect((await ranking()).data.map((r: any) => r.id)).not.toContain(id);

    await AppDataSource.query(`UPDATE reviews SET status = 'HIDDEN' WHERE id = $1`, [reviewIds[1]]);
    shown = await details(id);
    expect(Number(shown.review_count)).toBe(1);

    await AppDataSource.query(`UPDATE users SET status = 'ACTIVE' WHERE id = $1`, [users[3].id]);
    expect(Number((await details(id)).review_count)).toBe(2);
  });
});
