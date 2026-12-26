import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { setupTestDatabase, teardownTestDatabase } from './setup';

describe('Review reports', () => {
  let app: ReturnType<typeof createApp>;
  const stamp = Date.now();
  const users: Record<string, { id: string; token: string }> = {};
  let restaurantId: string;
  let reviewId: string;

  const register = async (key: string, roles: string[] = []) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Report', lastName: key, email: `report_${key}_${stamp}@example.com`, password: 'StrongPass123!' })
      .expect(201);
    const id = res.body.data.user.id;
    for (const role of roles) {
      await AppDataSource.query(
        `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE name = $2 ON CONFLICT DO NOTHING`,
        [id, role]
      );
    }
    users[key] = { id, token: res.body.data.tokens.accessToken };
  };
  const auth = (key: string) => ({ Authorization: `Bearer ${users[key].token}` });
  const report = (key: string, body: object = { reason: 'FAKE' }, id = reviewId) =>
    request(app).post(`/api/reviews/${id}/report`).set(auth(key)).send(body);
  const publicReviewIds = async () =>
    (await request(app).get(`/api/restaurants/${restaurantId}/reviews`).expect(200)).body.data.map((r: any) => r.id);

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    await register('author');
    await register('reporter');
    await register('other');
    await register('moderator', ['MODERATOR']);
    await register('admin', ['ADMIN']);

    [{ id: restaurantId }] = await AppDataSource.query(
      `INSERT INTO restaurants (name, slug, status) VALUES ($1, $1, 'ACTIVE') RETURNING id`,
      [`report-test-${stamp}`]
    );
    await AppDataSource.query(`UPDATE users SET email_verified = true WHERE id = $1`, [users.author.id]);
    const created = await request(app)
      .post(`/api/restaurants/${restaurantId}/reviews`)
      .set(auth('author'))
      .send({ rating: 1, comment: 'Terrible' })
      .expect(201);
    reviewId = created.body.data.id;
  }, 60_000); // five bcrypt-hashed registrations

  afterAll(async () => {
    await AppDataSource.query(`DELETE FROM reports WHERE target_id = $1`, [reviewId]);
    await AppDataSource.query(`DELETE FROM restaurants WHERE id = $1`, [restaurantId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = ANY($1)`, [Object.values(users).map((u) => u.id)]);
    await teardownTestDatabase();
  });

  it('lets a visitor report a review once, but not their own', async () => {
    await report('reporter').expect(201);
    expect((await report('reporter').expect(409)).body.errorCode).toBe('DUPLICATE_REPORT');
    expect((await report('author').expect(403)).body.errorCode).toBe('CANNOT_REPORT_OWN_REVIEW');
    await request(app).post(`/api/reviews/${reviewId}/report`).send({ reason: 'FAKE' }).expect(401);
  });

  it('refuses a wrong reason and an unknown review', async () => {
    expect((await report('other', { reason: 'NOPE' }).expect(400)).body.errorCode).toBe('VALIDATION_ERROR');
    await report('other', { reason: 'SPAM' }, '00000000-0000-4000-8000-000000000000').expect(404);
    await report('other', { reason: 'SPAM' }, 'not-an-id').expect(404);
  });

  it('shows reported reviews to moderators, not to visitors', async () => {
    await report('other', { reason: 'OFFENSIVE', description: 'Insults the staff' }).expect(201);
    await request(app).get('/api/admin/review-reports').set(auth('other')).expect(403);

    const list = await request(app).get('/api/admin/review-reports').set(auth('moderator')).expect(200);
    const row = list.body.data.find((r: any) => r.id === reviewId);
    expect(row.report_count).toBe(2);
    expect(row.reasons.sort()).toEqual(['FAKE', 'OFFENSIVE']);
    expect(row.descriptions).toEqual(['Insults the staff']);
    expect(row.comment).toBe('Terrible');
  });

  it('keeping a review closes its reports and leaves it online', async () => {
    const kept = await request(app)
      .put(`/api/admin/review-reports/${reviewId}`)
      .set(auth('moderator'))
      .send({ action: 'KEEP' })
      .expect(200);
    expect(kept.body.data.reports_closed).toBe(2);
    expect(await publicReviewIds()).toContain(reviewId);

    const list = await request(app).get('/api/admin/review-reports').set(auth('moderator')).expect(200);
    expect(list.body.data.map((r: any) => r.id)).not.toContain(reviewId);
    await request(app).put(`/api/admin/review-reports/${reviewId}`).set(auth('moderator')).send({ action: 'KEEP' }).expect(404);
  });

  it('hiding a review takes it off the site and remembers who decided', async () => {
    // Reported again after the first decision
    await report('reporter', { reason: 'SPAM' }).expect(201);
    await request(app).put(`/api/admin/review-reports/${reviewId}`).set(auth('admin')).send({ action: 'NOPE' }).expect(400);
    await request(app).put(`/api/admin/review-reports/${reviewId}`).set(auth('admin')).send({ action: 'HIDE' }).expect(200);

    expect(await publicReviewIds()).not.toContain(reviewId);
    const rows = await AppDataSource.query(
      `SELECT status, reviewed_by FROM reports WHERE target_id = $1 ORDER BY created_at`,
      [reviewId]
    );
    expect(rows.map((r: any) => r.status)).toEqual(['DISMISSED', 'DISMISSED', 'RESOLVED']);
    expect(rows[2].reviewed_by).toBe(users.admin.id);
    expect(rows[0].reviewed_by).toBe(users.moderator.id);
  });

  it('only the author can change the words and stars of a review', async () => {
    const refused = await request(app).put(`/api/reviews/${reviewId}`).set(auth('admin')).send({ rating: 5 }).expect(403);
    expect(refused.body.errorCode).toBe('INSUFFICIENT_PERMISSIONS');
    await request(app).put(`/api/reviews/${reviewId}`).set(auth('author')).send({ rating: 2 }).expect(200);
  });
});
