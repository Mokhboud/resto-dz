import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { setupTestDatabase, teardownTestDatabase } from './setup';

const ORAN = 31;

describe('Restaurant search', () => {
  let app: ReturnType<typeof createApp>;
  // In every search, so that only the restaurants of this test are found
  const token = `zqx${Date.now()}`;
  const ids: string[] = [];

  const addRestaurant = async (fields: Record<string, string | number>, category?: string) => {
    const columns = Object.keys(fields);
    const [{ id }] = await AppDataSource.query(
      `INSERT INTO restaurants (slug, status, ${columns.join(', ')})
       VALUES ($1, 'ACTIVE', ${columns.map((_, i) => `$${i + 2}`).join(', ')}) RETURNING id`,
      [`${token}-${ids.length}`, ...Object.values(fields)]
    );
    ids.push(id);
    if (category) {
      await AppDataSource.query(
        `INSERT INTO restaurant_categories (restaurant_id, category_id)
         SELECT $1, id FROM categories WHERE name_fr = $2`,
        [id, category]
      );
    }
    return id as string;
  };

  const search = async (text: string) => {
    const response = await request(app).get('/api/restaurants').query({ search: `${token} ${text}` }).expect(200);
    expect(response.body.pagination.total).toBe(response.body.data.length);
    return response.body.data.map((restaurant: any) => restaurant.id);
  };

  let pizzeria: string;
  let fish: string;
  let oranGrill: string;

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
    oranGrill = await addRestaurant({ name: `${token} Oran Grill`, wilaya_id: 16 });
    pizzeria = await addRestaurant({ name: `${token} Pizzéria El Bahia`, wilaya_id: ORAN }, 'Pizza');
    fish = await addRestaurant({ name: `${token} Chez Ali`, name_ar: `${token} مطعم الأسماك`, wilaya_id: ORAN });
  });

  afterAll(async () => {
    await AppDataSource.query(`DELETE FROM restaurants WHERE id = ANY($1)`, [ids]);
    await teardownTestDatabase();
  });

  it('finds restaurants by their wilaya', async () => {
    expect((await search('oran')).sort()).toEqual([oranGrill, pizzeria, fish].sort());
    expect(await search('alger')).toEqual([oranGrill]);
  });

  it('needs every word to match', async () => {
    expect(await search('bahia oran')).toEqual([pizzeria]);
    expect(await search('bahia alger')).toEqual([]);
  });

  it('ignores case and accents', async () => {
    expect(await search('PIZZERIA')).toEqual([pizzeria]);
  });

  it('finds the kind of food, also in Arabic', async () => {
    expect(await search('بيتزا')).toEqual([pizzeria]);
  });

  it('ignores the different ways of writing Arabic letters', async () => {
    expect(await search('اسماك')).toEqual([fish]);
  });

  it('allows a small spelling mistake in longer words', async () => {
    expect(await search('pizzzeria')).toEqual([pizzeria]);
  });

  it('shows first the restaurants whose name has the text', async () => {
    // The pizzeria and the fish restaurant are newer, so they would come first by date
    expect((await search('oran'))[0]).toBe(oranGrill);
  });

  it('finds a restaurant by its new name and kinds of food after a change', async () => {
    await AppDataSource.query(`UPDATE restaurants SET name = $1 WHERE id = $2`, [`${token} Chez Karim`, fish]);
    expect(await search('karim')).toEqual([fish]);
    expect(await search('ali')).toEqual([]);

    await AppDataSource.query(
      `INSERT INTO restaurant_categories (restaurant_id, category_id) SELECT $1, id FROM categories WHERE name_fr = 'Grill'`,
      [fish]
    );
    expect(await search('grill')).toEqual(expect.arrayContaining([fish]));
    await AppDataSource.query(`DELETE FROM restaurant_categories WHERE restaurant_id = $1`, [fish]);
    expect(await search('karim grill')).toEqual([]);
  });

  it('treats % and _ as plain characters', async () => {
    expect(await search('%')).toEqual([]);
    expect(await search('_')).toEqual([]);
  });
});
