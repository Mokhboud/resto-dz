import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { setupTestDatabase, teardownTestDatabase } from './setup';

describe('Corrections sent by visitors', () => {
  let app: ReturnType<typeof createApp>;
  const stamp = Date.now();
  const users: Record<string, { id: string; token: string }> = {};
  let restaurantId: string;

  const register = async (key: string, roles: string[] = []) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Fix', lastName: key, email: `fix_${key}_${stamp}@example.com`, password: 'StrongPass123!' })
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
  const report = (body: object, id = restaurantId) => request(app).post(`/api/restaurants/${id}/report`).send(body);
  const apply = (reportId: string, key = 'moderator') =>
    request(app).put(`/api/admin/restaurant-reports/${reportId}/apply`).set(auth(key));
  const restaurant = async () =>
    (await AppDataSource.query(`SELECT phone, address, latitude, longitude, status, phone_checked_at FROM restaurants WHERE id = $1`, [restaurantId]))[0];

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    await register('visitor');
    await register('moderator', ['MODERATOR']);
    [{ id: restaurantId }] = await AppDataSource.query(
      `INSERT INTO restaurants (name, slug, status, phone, address, latitude, longitude)
       VALUES ($1, $1, 'ACTIVE', '0550000000', 'Old street', 36.7, 3.0) RETURNING id`,
      [`fix-test-${stamp}`]
    );
  }, 60_000);

  afterAll(async () => {
    await AppDataSource.query(`DELETE FROM reports WHERE target_id = $1`, [restaurantId]);
    await AppDataSource.query(`DELETE FROM restaurants WHERE id = $1`, [restaurantId]);
    await AppDataSource.query(`DELETE FROM users WHERE id = ANY($1)`, [Object.values(users).map((u) => u.id)]);
    await teardownTestDatabase();
  });

  it('keeps the right value that the visitor gives', async () => {
    const res = await report({ reason: 'WRONG_PHONE', phone: '+213 555 12 34 56' }).expect(201);
    const [{ suggestion }] = await AppDataSource.query(`SELECT suggestion FROM reports WHERE id = $1`, [res.body.data.id]);
    expect(suggestion).toEqual({ phone: '0555123456' });
  });

  it('refuses a wrong phone, a place outside Algeria and an unknown restaurant', async () => {
    expect((await report({ reason: 'WRONG_PHONE', phone: '12345' }).expect(400)).body.errorCode).toBe('VALIDATION_ERROR');
    await report({ reason: 'WRONG_LOCATION', latitude: 48.85, longitude: 2.35 }).expect(400);
    await report({ reason: 'WRONG_LOCATION', latitude: 36.7 }).expect(400);
    await report({ reason: 'OTHER' }, '00000000-0000-4000-8000-000000000000').expect(404);
    await report({ reason: 'OTHER' }, 'not-an-id').expect(404);
  });

  it('lets staff apply a phone, address and place, and only staff', async () => {
    const phone = (await report({ reason: 'WRONG_PHONE', phone: '0661 22 33 44' }).expect(201)).body.data.id;
    const place = (await report({ reason: 'WRONG_LOCATION', latitude: 35.6971, longitude: -0.6308, address: '12 Rue Larbi Ben Mhidi, Oran' }).expect(201)).body.data.id;

    await apply(phone, 'visitor').expect(403);
    await request(app).put(`/api/admin/restaurant-reports/${phone}/apply`).expect(401);

    await apply(phone).expect(200);
    await apply(place).expect(200);
    const now = await restaurant();
    expect(now.phone).toBe('0661223344');
    expect(now.phone_checked_at).not.toBeNull();
    expect(now.address).toBe('12 Rue Larbi Ben Mhidi, Oran');
    expect(Number(now.latitude)).toBeCloseTo(35.6971, 4);
    expect(Number(now.longitude)).toBeCloseTo(-0.6308, 4);
    expect(now.status).toBe('ACTIVE');

    expect((await apply(phone).expect(409)).body.errorCode).toBe('REPORT_ALREADY_HANDLED');
    const [{ status }] = await AppDataSource.query(`SELECT status FROM reports WHERE id = $1`, [phone]);
    expect(status).toBe('RESOLVED');
  });

  it('has nothing to apply when the visitor gave no value', async () => {
    const id = (await report({ reason: 'WRONG_INFO', description: 'The menu is old' }).expect(201)).body.data.id;
    expect((await apply(id).expect(400)).body.errorCode).toBe('NOTHING_TO_APPLY');
    await apply('not-an-id').expect(404);
  });

  it('hides a closed restaurant without deleting it, and takes no more reports for it', async () => {
    const id = (await report({ reason: 'CLOSED' }).expect(201)).body.data.id;
    const res = await apply(id).expect(200);
    expect(res.body.data.hidden).toBe(true);
    expect((await restaurant()).status).toBe('SUSPENDED');
    await report({ reason: 'OTHER' }).expect(404);
  });

  it('shows staff the current value next to the proposed one', async () => {
    const list = await request(app).get('/api/admin/restaurant-reports').set(auth('moderator')).expect(200);
    const row = list.body.data.find((r: any) => r.restaurant_id === restaurantId && r.reason === 'WRONG_PHONE' && r.status === 'PENDING');
    expect(row.suggestion).toEqual({ phone: '0555123456' });
    expect(row.current_phone).toBe('0661223344');
  });
});
