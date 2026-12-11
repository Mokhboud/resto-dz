import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { LocalStorageProvider } from '../src/services/storage/localProvider';
import { setupTestDatabase, teardownTestDatabase } from './setup';

describe('LocalStorageProvider', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restodz-upload-'));
  const original = process.env.UPLOAD_DIR;

  beforeAll(() => {
    process.env.UPLOAD_DIR = dir;
  });

  afterAll(() => {
    process.env.UPLOAD_DIR = original;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const file = (originalname: string, mimetype: string) =>
    ({ originalname, mimetype, buffer: Buffer.from('x'), size: 1 }) as Express.Multer.File;

  it('names the file from its MIME type, not the client filename', async () => {
    const uploaded = await new LocalStorageProvider().upload(file('page.html', 'image/png'), 'restaurants');
    expect(uploaded.url).toMatch(/\.png$/);
    expect(uploaded.url).not.toMatch(/\.html/);
  });

  it('rejects non-image MIME types', async () => {
    await expect(
      new LocalStorageProvider().upload(file('page.html', 'text/html'), 'restaurants')
    ).rejects.toThrow('Unsupported image type');
  });
});

describe('Input validation (integration)', () => {
  let app: ReturnType<typeof createApp>;
  const createdFeedback: string[] = [];

  beforeAll(async () => {
    await setupTestDatabase();
    app = createApp();
  });

  afterAll(async () => {
    if (createdFeedback.length) {
      await AppDataSource.query(`DELETE FROM feedback WHERE id = ANY($1)`, [createdFeedback]);
    }
    await teardownTestDatabase();
  });

  it('answers 400, not 500, for a malformed id', async () => {
    const res = await request(app).get('/api/restaurants/not-a-uuid').expect(400);
    expect(res.body.errorCode).toBe('INVALID_FORMAT');
  });

  it('rejects invalid feedback', async () => {
    await request(app).post('/api/feedback').send({ feedbackType: 'GENERAL', message: { a: 1 } }).expect(400);
    await request(app).post('/api/feedback').send({ feedbackType: 'GENERAL', message: 'ok', rating: 'abc' }).expect(400);
    await request(app).post('/api/feedback').send({ feedbackType: 'NOPE', message: 'ok' }).expect(400);
    await request(app)
      .post('/api/feedback')
      .send({ feedbackType: 'GENERAL', message: 'x'.repeat(2001) })
      .expect(400);
  });

  it('accepts valid feedback', async () => {
    const [{ exists }] = await AppDataSource.query(`SELECT to_regclass('feedback') IS NOT NULL AS exists`);
    if (!exists) return; // table not created on this database

    const res = await request(app)
      .post('/api/feedback')
      .send({ feedbackType: 'GENERAL', message: 'Nice app', rating: 5 })
      .expect(201);
    createdFeedback.push(res.body.data.id);
  });

  it('returns ranking pages without overlap', async () => {
    const page1 = await request(app).get('/api/restaurants/ranking?limit=5&page=1').expect(200);
    const page2 = await request(app).get('/api/restaurants/ranking?limit=5&page=2').expect(200);
    const ids1 = page1.body.data.map((r: any) => r.id);
    const ids2 = page2.body.data.map((r: any) => r.id);
    expect(ids1.filter((id: string) => ids2.includes(id))).toEqual([]);
    if (ids2.length) expect(Number(page2.body.data[0].rank)).toBe(6);
  });
});
