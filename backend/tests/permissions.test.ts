import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { emailService } from '../src/services/emailService';
import * as storage from '../src/services/storage';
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
      await AppDataSource.query(`UPDATE restaurants SET status = 'ACTIVE' WHERE id = $1`, [restaurantId]);
      await AppDataSource.query(`UPDATE users SET email_verified = true WHERE id = $1`, [users.customer.id]);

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

  describe('opening hours', () => {
    const save = (id: string, who: string, hours: unknown) =>
      request(app).put(`/api/restaurants/${id}/hours`).set(auth(who)).send({ hours });
    const monday = { day_of_week: 1, is_closed: false, open_time: '11:00', close_time: '01:00' };
    const friday = { day_of_week: 5, is_closed: true };

    it('an owner can replace and clear the hours, and reads them back', async () => {
      const id = await createRestaurant('owner');
      await save(id, 'owner', [{ ...monday, day_of_week: 0 }]).expect(200);
      await save(id, 'owner', [monday, friday]).expect(200);

      const res = await request(app).get(`/api/owner/restaurants/${id}`).set(auth('owner')).expect(200);
      expect(res.body.data.opening_hours).toEqual([
        { day_of_week: 1, open_time: '11:00:00', close_time: '01:00:00', is_closed: false },
        { day_of_week: 5, open_time: null, close_time: null, is_closed: true },
      ]);

      const cleared = await save(id, 'owner', []).expect(200);
      expect(cleared.body.data).toEqual([]);
    });

    it('a day can have two time ranges, read back in order', async () => {
      const id = await createRestaurant('owner');
      const evening = { day_of_week: 3, is_closed: false, open_time: '19:00', close_time: '00:30' };
      const lunch = { day_of_week: 3, is_closed: false, open_time: '12:00', close_time: '15:00' };
      await save(id, 'owner', [evening, lunch]).expect(200);

      const res = await request(app).get(`/api/owner/restaurants/${id}`).set(auth('owner')).expect(200);
      expect(res.body.data.opening_hours).toEqual([
        { day_of_week: 3, open_time: '12:00:00', close_time: '15:00:00', is_closed: false },
        { day_of_week: 3, open_time: '19:00:00', close_time: '00:30:00', is_closed: false },
      ]);
    });

    it('only the owner or an admin can change them', async () => {
      const id = await createRestaurant('owner');
      await save(id, 'customer', [monday]).expect(403);
      await request(app).put(`/api/restaurants/${id}/hours`).send({ hours: [monday] }).expect(401);
      await save(id, 'admin', [monday]).expect(200);
    });

    it('refuses wrong hours and keeps the saved ones', async () => {
      const id = await createRestaurant('owner');
      await save(id, 'owner', [monday]).expect(200);
      for (const wrong of [
        [monday, monday],
        // Overlapping ranges, also when the first one ends after midnight
        [{ ...monday, open_time: '12:00', close_time: '15:00' }, { ...monday, open_time: '14:00', close_time: '23:00' }],
        [monday, { ...monday, open_time: '23:00', close_time: '23:30' }],
        // Three ranges, or closed and open on the same day
        [
          { ...monday, open_time: '08:00', close_time: '09:00' },
          { ...monday, open_time: '12:00', close_time: '15:00' },
          { ...monday, open_time: '19:00', close_time: '23:00' },
        ],
        [{ ...monday, open_time: '12:00', close_time: '15:00' }, { day_of_week: 1, is_closed: true }],
        [{ ...monday, day_of_week: 7 }],
        [{ ...monday, open_time: '25:00' }],
        [{ ...monday, close_time: '11:00' }],
        [{ day_of_week: 2, is_closed: false }],
      ]) {
        await save(id, 'owner', wrong).expect(400);
      }
      const rows = await AppDataSource.query(`SELECT day_of_week FROM opening_hours WHERE restaurant_id = $1`, [id]);
      expect(rows).toEqual([{ day_of_week: 1 }]);
    });
  });

  describe('menu', () => {
    const call = (method: 'get' | 'post' | 'put' | 'delete', url: string, who: string, body?: object) =>
      request(app)[method](`/api${url}`).set(auth(who)).send(body);

    it('an owner builds, changes and removes a menu; visitors do not see hidden dishes', async () => {
      const id = await createRestaurant('owner');
      const section = async (name: string) =>
        (await call('post', `/restaurants/${id}/menu/categories`, 'owner', { name, name_ar: null }).expect(201)).body.data.id;
      const pizzas = await section('Pizzas');
      const drinks = await section('Boissons');
      const dish = async (name: string, price: number | null) =>
        (await call('post', `/restaurants/${id}/menu/items`, 'owner', { category_id: pizzas, name, price }).expect(201)).body.data.id;
      const margherita = await dish('Margherita', 800);
      const calzone = await dish('Calzone', null);

      await call('put', `/menu/items/${margherita}`, 'owner', { price: 850.5, name_ar: 'مارغريتا' }).expect(200);
      await call('put', `/menu/items/${calzone}`, 'owner', { is_available: false }).expect(200);
      await call('put', `/menu/categories/${drinks}`, 'owner', { name: 'Jus' }).expect(200);

      const shape = (res: any) =>
        res.body.data.map((s: any) => [s.name, s.items.map((i: any) => [i.name, i.name_ar, i.price])]);
      const publicMenu = await request(app).get(`/api/restaurants/${id}/menu`).expect(200);
      expect(shape(publicMenu)).toEqual([['Pizzas', [['Margherita', 'مارغريتا', '850.50']]], ['Jus', []]]);
      const ownerMenu = await call('get', `/owner/restaurants/${id}/menu`, 'owner').expect(200);
      expect(shape(ownerMenu)[0][1]).toEqual([['Margherita', 'مارغريتا', '850.50'], ['Calzone', null, null]]);

      await call('put', `/menu/items/${margherita}`, 'owner', { price: -1 }).expect(400);
      // The restaurant of a dish cannot be changed
      await call('put', `/menu/items/${margherita}`, 'owner', { restaurant_id: id }).expect(400);

      await call('delete', `/menu/categories/${pizzas}`, 'owner').expect(200);
      expect(await AppDataSource.query(`SELECT id FROM menu_items WHERE restaurant_id = $1`, [id])).toEqual([]);
    });

    it('an owner can reorder the sections and the dishes, but only of their own menu', async () => {
      const build = async () => {
        const id = await createRestaurant('owner');
        const sections: string[] = [];
        for (const name of ['Plats', 'Boissons', 'Desserts']) {
          sections.push((await call('post', `/restaurants/${id}/menu/categories`, 'owner', { name }).expect(201)).body.data.id);
        }
        const dishes: string[] = [];
        for (const name of ['Couscous', 'Chorba']) {
          dishes.push(
            (await call('post', `/restaurants/${id}/menu/items`, 'owner', { category_id: sections[0], name }).expect(201)).body.data.id
          );
        }
        return { id, sections, dishes };
      };
      const { id, sections, dishes } = await build();
      const other = await build();
      const order = (who: string, body: object) => call('put', `/owner/restaurants/${id}/menu/order`, who, body);

      await order('owner', { ids: [sections[2], sections[0], sections[1]] }).expect(200);
      await order('owner', { category_id: sections[0], ids: [dishes[1], dishes[0]] }).expect(200);

      const refused: [string, object, number][] = [
        ['customer', { ids: sections }, 403],
        ['owner', { ids: [] }, 400],
        ['owner', { ids: [sections[0], sections[0]] }, 400],
        ['owner', { ids: [sections[0], other.sections[0]] }, 404],
        ['owner', { category_id: sections[1], ids: dishes }, 404],
        ['owner', { category_id: other.sections[0], ids: other.dishes }, 404],
      ];
      for (const [who, body, status] of refused) await order(who, body).expect(status);
      await request(app).put(`/api/owner/restaurants/${id}/menu/order`).send({ ids: sections }).expect(401);

      const menu = (await request(app).get(`/api/restaurants/${id}/menu`).expect(200)).body.data;
      expect(menu.map((s: any) => [s.name, s.items.map((i: any) => i.name)])).toEqual([
        ['Desserts', []],
        ['Plats', ['Chorba', 'Couscous']],
        ['Boissons', []],
      ]);
    });

    it('someone else cannot read the hidden menu or change it', async () => {
      const id = await createRestaurant('owner');
      const section = (await call('post', `/restaurants/${id}/menu/categories`, 'owner', { name: 'Plats' })).body.data.id;
      const item = (
        await call('post', `/restaurants/${id}/menu/items`, 'owner', { category_id: section, name: 'Couscous' })
      ).body.data.id;

      await call('get', `/owner/restaurants/${id}/menu`, 'customer').expect(403);
      await call('put', `/menu/categories/${section}`, 'customer', { name: 'Autre' }).expect(403);
      await call('put', `/menu/items/${item}`, 'customer', { price: 1 }).expect(403);
      await call('delete', `/menu/items/${item}`, 'customer').expect(403);
      await request(app).put(`/api/menu/items/${item}`).send({ price: 1 }).expect(401);
      await call('put', `/menu/items/${item}`, 'admin', { price: 900 }).expect(200);
    });
  });

  describe('photos', () => {
    let count = 0;
    const deleted: string[] = [];
    beforeAll(() => {
      // Nothing may reach the real storage
      jest.spyOn(storage, 'getStorageProvider').mockReturnValue({
        upload: async () => {
          const url = `https://img.example.com/upload/v1/photo${++count}.jpg`;
          return { url, thumbnailUrl: url, publicId: 'x', size: 1, format: 'jpg' };
        },
        delete: async (id: string) => void deleted.push(id),
      });
    });
    afterAll(() => jest.restoreAllMocks());

    const send = (who: string, id: string) =>
      request(app)
        .post(`/api/restaurants/${id}/photos`)
        .set(auth(who))
        .attach('photo', Buffer.from('x'), { filename: 'a.jpg', contentType: 'image/jpeg' });
    const shown = async (id: string) =>
      (await request(app).get(`/api/restaurants/${id}/photos`).expect(200)).body.data.map((p: any) => [p.id, p.is_cover]);

    it('shows a visitor photo only after approval, then as cover in the list', async () => {
      const id = await createRestaurant('owner');
      const name = `Photo Test ${stamp}`;
      await AppDataSource.query(`UPDATE restaurants SET status = 'ACTIVE', name = $2 WHERE id = $1`, [id, name]);
      const inList = async () =>
        (await request(app).get('/api/restaurants').query({ search: name }).expect(200)).body.data[0];
      expect(await inList()).toMatchObject({ cover_photo: null, category_names: [], verification_status: 'UNVERIFIED' });

      const photo = (await send('customer', id).expect(201)).body.data;
      expect(photo.status).toBe('PENDING');
      expect(await shown(id)).toEqual([]);
      expect((await inList()).cover_photo).toBeNull();

      await request(app).get('/api/admin/photos/pending').set(auth('customer')).expect(403);
      const pending = await request(app).get('/api/admin/photos/pending').set(auth('admin')).expect(200);
      expect(pending.body.data.map((p: any) => p.id)).toContain(photo.id);
      await request(app).put(`/api/admin/photos/${photo.id}/approve`).set(auth('customer')).expect(403);
      await request(app).put(`/api/admin/photos/${photo.id}/approve`).set(auth('admin')).expect(200);
      expect(await shown(id)).toEqual([[photo.id, true]]);
      expect((await inList()).cover_photo).toBe(photo.url);

      // The owner's photo is shown at once and can become the cover
      const own = (await send('owner', id).expect(201)).body.data;
      expect(own).toMatchObject({ status: 'ACTIVE', is_cover: false });
      const setCover = (photoId: string) =>
        request(app).put(`/api/restaurants/${id}/photos/${photoId}/cover`).set(auth('owner'));
      await setCover(id).expect(404);
      expect(await shown(id)).toEqual([[photo.id, true], [own.id, false]]);
      await setCover(own.id).expect(200);
      expect(await shown(id)).toEqual([[photo.id, false], [own.id, true]]);

      // Owners can remove a visitor's photo; other people cannot
      await request(app).delete(`/api/restaurant-photos/${photo.id}`).set(auth('claimerA')).expect(403);
      await request(app).delete(`/api/restaurant-photos/${photo.id}`).set(auth('owner')).expect(200);
      expect(await shown(id)).toEqual([[own.id, true]]);
      expect(deleted).toEqual(['photo1']);
    });

    it('refuses a visitor photo for a restaurant that is not online', async () => {
      await send('customer', await createRestaurant('owner')).expect(404);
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
    const claim = async (key: string, restaurantId: string, language?: string) => {
      const res = await request(app).post(`/api/restaurants/${restaurantId}/claim`).set(auth(key)).send({ language }).expect(201);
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
      await AppDataSource.query(`UPDATE restaurants SET name = 'Chez <b>Ali</b>' WHERE id = $1`, [restaurantId]);
      const claimA = await claim('claimerA', restaurantId, 'ar');
      const claimB = await claim('claimerB', restaurantId);
      const sendMail = jest.spyOn((emailService as any).transporter, 'sendMail');

      await approve(claimA).expect(200);

      // Both people are told, each in their language
      for (let i = 0; i < 100 && sendMail.mock.calls.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
      const mails = Object.fromEntries(sendMail.mock.calls.map(([mail]: any) => [mail.to, mail]));
      sendMail.mockRestore();
      const [accepted, refused] = ['claimerA', 'claimerB'].map((key) => mails[`perm_${key}_${stamp}@example.com`.toLowerCase()]);
      expect(accepted.subject).toContain('تم قبول طلبك');
      expect(accepted.html).toContain(`/restaurants/${restaurantId}/menu?lang=ar`);
      expect(accepted.html).toContain('Chez &lt;b&gt;Ali&lt;/b&gt;');
      expect(refused.subject).toContain('Réponse à votre demande');

      const [r] = await AppDataSource.query(
        `SELECT owner_id, verification_status FROM restaurants WHERE id = $1`,
        [restaurantId]
      );
      expect(r).toEqual({ owner_id: users.claimerA.id, verification_status: 'CLAIMED' });
      // The new owner can use the owner pages right away
      await request(app).get(`/api/owner/restaurants/${restaurantId}/menu`).set(auth('claimerA')).expect(200);

      const [b] = await AppDataSource.query(`SELECT status FROM restaurant_claims WHERE id = $1`, [claimB]);
      expect(b.status).toBe('REJECTED');
    });
  });
});
