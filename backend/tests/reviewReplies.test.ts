import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { setupTestDatabase, teardownTestDatabase } from './setup';

describe('Owner replies and changing your own review', () => {
  let app: ReturnType<typeof createApp>;
  const stamp = Date.now();
  const users: Record<string, { id: string; token: string }> = {};
  let restaurantId: string;
  let reviewId: string;

  const register = async (key: string, roles: string[] = []) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Reply', lastName: key, email: `reply_${key}_${stamp}@example.com`, password: 'StrongPass123!' })
      .expect(201);
    const id = res.body.data.user.id;
    for (const role of roles) {
      await AppDataSource.query(
        `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE name = $2 ON CONFLICT DO NOTHING`,
        [id, role]
      );
    }
    await AppDataSource.query(`UPDATE users SET email_verified = true WHERE id = $1`, [id]);
    users[key] = { id, token: res.body.data.tokens.accessToken };
  };
  const auth = (key: string) => ({ Authorization: `Bearer ${users[key].token}` });
  const reply = (key: string, text: string, id = reviewId) =>
    request(app).post(`/api/reviews/${id}/response`).set(auth(key)).send({ response: text });
  const publicReviews = async () =>
    (await request(app).get(`/api/restaurants/${restaurantId}/reviews`).expect(200)).body.data;
  const writeReview = async (key: string, rating: number, comment: string) =>
    (await request(app).post(`/api/restaurants/${restaurantId}/reviews`).set(auth(key)).send({ rating, comment }).expect(201))
      .body.data.id;

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    await register('owner');
    await register('author');
    await register('other');
    await register('moderator', ['MODERATOR']);
    await register('admin', ['ADMIN']);

    [{ id: restaurantId }] = await AppDataSource.query(
      `INSERT INTO restaurants (name, slug, status, owner_id) VALUES ($1, $1, 'ACTIVE', $2) RETURNING id`,
      [`reply-test-${stamp}`, users.owner.id]
    );
    reviewId = await writeReview('author', 2, 'Cold food');
  }, 60_000); // five bcrypt-hashed registrations

  afterAll(async () => {
    await AppDataSource.query(`DELETE FROM restaurants WHERE id = $1`, [restaurantId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = ANY($1)`, [Object.values(users).map((u) => u.id)]);
    await teardownTestDatabase();
  });

  it('lets only the owner reply, once, and shows the reply under the review', async () => {
    await reply('other', 'Not mine').expect(403);
    await reply('admin', 'Staff should not speak for the owner').expect(403);
    await reply('author', 'Replying to myself').expect(403);
    expect((await reply('owner', '   ').expect(400)).body.errorCode).toBe('VALIDATION_ERROR');

    await reply('owner', '  Sorry, we fixed the oven.  ').expect(201);
    expect((await reply('owner', 'Again').expect(409)).body.errorCode).toBe('RESPONSE_ALREADY_EXISTS');

    const shown = (await publicReviews()).find((r: any) => r.id === reviewId);
    expect(shown.reply).toBe('Sorry, we fixed the oven.');
    expect(shown.reply_id).toBeTruthy();
  });

  it('refuses unknown reviews', async () => {
    await reply('owner', 'Hi', '00000000-0000-4000-8000-000000000000').expect(404);
    await reply('owner', 'Hi', 'not-an-id').expect(404);
  });

  it('lets the owner edit and delete the reply, and staff only delete it', async () => {
    const replyId = (await publicReviews()).find((r: any) => r.id === reviewId).reply_id;

    await request(app).put(`/api/review-responses/${replyId}`).set(auth('other')).send({ response: 'x' }).expect(403);
    await request(app).put(`/api/review-responses/${replyId}`).set(auth('admin')).send({ response: 'x' }).expect(403);
    await request(app).put(`/api/review-responses/${replyId}`).set(auth('owner')).send({ response: 'Fixed now' }).expect(200);
    expect((await publicReviews()).find((r: any) => r.id === reviewId).reply).toBe('Fixed now');

    await request(app).delete(`/api/review-responses/${replyId}`).set(auth('other')).expect(403);
    await request(app).delete(`/api/review-responses/${replyId}`).set(auth('moderator')).expect(200);
    expect((await publicReviews()).find((r: any) => r.id === reviewId).reply).toBeNull();
    await request(app).delete(`/api/review-responses/${replyId}`).set(auth('owner')).expect(404);
  });

  it('stops a former owner from changing their old reply', async () => {
    await reply('owner', 'Old answer').expect(201);
    const replyId = (await publicReviews()).find((r: any) => r.id === reviewId).reply_id;
    await AppDataSource.query(`UPDATE restaurants SET owner_id = NULL WHERE id = $1`, [restaurantId]);
    try {
      await request(app).put(`/api/review-responses/${replyId}`).set(auth('owner')).send({ response: 'x' }).expect(403);
    } finally {
      await AppDataSource.query(`UPDATE restaurants SET owner_id = $2 WHERE id = $1`, [restaurantId, users.owner.id]);
    }
  });

  it('lets the author edit their review, but nobody else', async () => {
    await request(app).put(`/api/reviews/${reviewId}`).set(auth('other')).send({ rating: 5 }).expect(403);
    await request(app).put(`/api/reviews/${reviewId}`).set(auth('author')).send({ rating: 4, comment: 'Better now' }).expect(200);
    const shown = (await publicReviews()).find((r: any) => r.id === reviewId);
    expect(shown.comment).toBe('Better now');
    expect(Number(shown.overall_rating)).toBe(4);
  });

  it('lets the author delete their review for good and write a new one', async () => {
    await request(app).delete(`/api/reviews/${reviewId}`).set(auth('other')).expect(403);
    await request(app).delete(`/api/reviews/${reviewId}`).set(auth('author')).expect(200);
    expect((await publicReviews()).some((r: any) => r.id === reviewId)).toBe(false);
    const [{ n }] = await AppDataSource.query(`SELECT COUNT(*)::int AS n FROM review_responses WHERE review_id = $1`, [reviewId]);
    expect(n).toBe(0);

    reviewId = await writeReview('author', 5, 'Came back, great');
  });

  it('keeps a review that staff hid: the author cannot delete it to post again', async () => {
    await request(app).delete(`/api/reviews/${reviewId}`).set(auth('admin')).expect(200);
    await request(app).delete(`/api/reviews/${reviewId}`).set(auth('author')).expect(404);
    const [{ status }] = await AppDataSource.query(`SELECT status FROM reviews WHERE id = $1`, [reviewId]);
    expect(status).toBe('HIDDEN');
    await request(app).post(`/api/restaurants/${restaurantId}/reviews`).set(auth('author')).send({ rating: 5 }).expect(409);
  });
});
