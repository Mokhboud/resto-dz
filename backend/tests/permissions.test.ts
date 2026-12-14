import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { setupTestDatabase, teardownTestDatabase } from './setup';

/**
 * Permission edge cases: self-reviews, admin status changes, claim approval.
 */
describe('Permission edge cases', () => {
  let app: ReturnType<typeof createApp>;
  const stamp = Date.now();
  const users: Record<string, { id: string; token: string }> = {};
  const restaurantIds: string[] = [];

  const register = async (key: string, roles: string[] = []) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Perm', lastName: key, email: `perm_${key}_${stamp}@example.com`, password: 'StrongPass123!' })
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

  const createRestaurant = async (ownerKey: string) => {
    const res = await request(app)
      .post('/api/restaurants')
      .set(auth(ownerKey))
      .send({ name: `Perm Test Restaurant ${stamp}` })
      .expect(201);
    restaurantIds.push(res.body.data.id);
    return res.body.data.id as string;
  };

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    await register('owner');
    await register('customer');
    await register('claimerA');
    await register('claimerB');
    await register('admin', ['ADMIN']);
    await register('admin2', ['ADMIN']);
    await register('superadmin', ['SUPER_ADMIN']);
  }, 60_000); // seven bcrypt-hashed registrations

  afterAll(async () => {
    if (restaurantIds.length) {
      await AppDataSource.query(`DELETE FROM restaurants WHERE id = ANY($1)`, [restaurantIds]);
    }
    await AppDataSource.query(`DELETE FROM users WHERE id = ANY($1)`, [Object.values(users).map((u) => u.id)]);
    await teardownTestDatabase();
  });

  describe('reviews', () => {
    it('an owner cannot review their own restaurant, others can', async () => {
      const restaurantId = await createRestaurant('owner');

      const own = await request(app)
        .post(`/api/restaurants/${restaurantId}/reviews`)
        .set(auth('owner'))
        .send({ rating: 5 })
        .expect(403);
      expect(own.body.errorCode).toBe('CANNOT_REVIEW_OWN_RESTAURANT');

      await request(app)
        .post(`/api/restaurants/${restaurantId}/reviews`)
        .set(auth('customer'))
        .send({ rating: 4 })
        .expect(201);
    });
  });

  describe('restaurant edits', () => {
    it('clears a field sent as null and keeps omitted fields', async () => {
      const restaurantId = await createRestaurant('owner');
      await request(app)
        .put(`/api/restaurants/${restaurantId}`)
        .set(auth('owner'))
        .send({ description: 'Old description', address: '1 Rue Didouche' })
        .expect(200);

      await request(app)
        .put(`/api/restaurants/${restaurantId}`)
        .set(auth('owner'))
        .send({ description: null })
        .expect(200);

      const [r] = await AppDataSource.query(`SELECT description, address FROM restaurants WHERE id = $1`, [restaurantId]);
      expect(r.description).toBeNull();
      expect(r.address).toBe('1 Rue Didouche');
    });

    it('leaves an unknown price empty instead of inventing one', async () => {
      const restaurantId = await createRestaurant('owner');
      const price = async () =>
        (await AppDataSource.query(`SELECT price_level FROM restaurants WHERE id = $1`, [restaurantId]))[0].price_level;
      const save = (price_level: number | null) =>
        request(app).put(`/api/restaurants/${restaurantId}`).set(auth('owner')).send({ price_level }).expect(200);

      expect(await price()).toBeNull();
      await save(3);
      expect(await price()).toBe(3);
      await save(null);
      expect(await price()).toBeNull();
    });

    it('drops the translated names only when the name really changes', async () => {
      const restaurantId = await createRestaurant('owner');
      await AppDataSource.query(`UPDATE restaurants SET name_ar = 'الكنوز', name_fr = 'Les Trésors' WHERE id = $1`, [restaurantId]);
      const rename = async (name: string) => {
        await request(app).put(`/api/restaurants/${restaurantId}`).set(auth('owner')).send({ name }).expect(200);
        const [r] = await AppDataSource.query(`SELECT name_ar, name_fr FROM restaurants WHERE id = $1`, [restaurantId]);
        return r;
      };

      expect(await rename(`Perm Test Restaurant ${stamp}`)).toEqual({ name_ar: 'الكنوز', name_fr: 'Les Trésors' });
      expect(await rename('A Different Name')).toEqual({ name_ar: null, name_fr: null });
    });
  });

  describe('admin user status', () => {
    const setStatus = (actor: string, target: string, status: string) =>
      request(app).put(`/api/admin/users/${users[target].id}/status`).set(auth(actor)).send({ status });

    it('an admin cannot change their own status', async () => {
      const res = await setStatus('admin', 'admin', 'SUSPENDED').expect(400);
      expect(res.body.errorCode).toBe('CANNOT_CHANGE_OWN_STATUS');
    });

    it('an admin cannot suspend a super admin or another admin', async () => {
      await setStatus('admin', 'superadmin', 'SUSPENDED').expect(403);
      await setStatus('admin', 'admin2', 'SUSPENDED').expect(403);
    });

    it('an admin can suspend a regular user', async () => {
      await setStatus('admin', 'customer', 'SUSPENDED').expect(200);
      await setStatus('admin', 'customer', 'ACTIVE').expect(200);
    });

    it('a super admin can suspend an admin', async () => {
      await setStatus('superadmin', 'admin2', 'SUSPENDED').expect(200);
      await setStatus('superadmin', 'admin2', 'ACTIVE').expect(200);
    });
  });

  describe('restaurant claims', () => {
    const claim = async (key: string, restaurantId: string) => {
      const res = await request(app).post(`/api/restaurants/${restaurantId}/claim`).set(auth(key)).send({}).expect(201);
      return res.body.data.id as string;
    };
    const approve = (claimId: string) =>
      request(app).put(`/api/admin/restaurant-claims/${claimId}/approve`).set(auth('admin'));

    it('refuses to hand a restaurant with a real owner to someone else', async () => {
      const restaurantId = await createRestaurant('owner');
      const claimId = await claim('claimerA', restaurantId);

      const res = await approve(claimId).expect(409);
      expect(res.body.errorCode).toBe('RESTAURANT_ALREADY_OWNED');

      const [r] = await AppDataSource.query(`SELECT owner_id FROM restaurants WHERE id = $1`, [restaurantId]);
      expect(r.owner_id).toBe(users.owner.id);
    });

    it('approves a claim on an admin-placeholder restaurant and rejects rival claims', async () => {
      const restaurantId = await createRestaurant('admin');
      const claimA = await claim('claimerA', restaurantId);
      const claimB = await claim('claimerB', restaurantId);

      await approve(claimA).expect(200);

      const [r] = await AppDataSource.query(`SELECT owner_id FROM restaurants WHERE id = $1`, [restaurantId]);
      expect(r.owner_id).toBe(users.claimerA.id);

      const [b] = await AppDataSource.query(`SELECT status FROM restaurant_claims WHERE id = $1`, [claimB]);
      expect(b.status).toBe('REJECTED');
    });
  });
});
