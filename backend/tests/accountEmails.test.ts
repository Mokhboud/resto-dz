import request from 'supertest';
import { createApp } from '../src/app';
import { AppDataSource } from '../src/config/database';
import { emailService } from '../src/services/emailService';
import { setupTestDatabase, teardownTestDatabase } from './setup';

/** Follows the links in the emails the way a user would */
describe('account emails', () => {
  const app = createApp();
  const email = `mailflow_${Date.now()}@example.com`;
  const sent: { to: string; html: string }[] = [];

  const lastLink = () => new URL(sent[sent.length - 1].html.match(/href="([^"]+)"/)![1]);
  const waitForMail = async (count: number) => {
    for (let i = 0; i < 100 && sent.length < count; i++) await new Promise((r) => setTimeout(r, 50));
    expect(sent).toHaveLength(count);
  };

  beforeAll(async () => {
    await setupTestDatabase();
    jest.spyOn((emailService as any).transporter, 'sendMail').mockImplementation(async (mail: any) => {
      sent.push(mail);
      return { messageId: 'test' };
    });
  }, 60000);

  afterAll(async () => {
    jest.restoreAllMocks();
    await AppDataSource.query(`DELETE FROM users WHERE email = $1`, [email]);
    await teardownTestDatabase();
  });

  it('verifies the address with the link sent at registration', async () => {
    await request(app)
      .post('/api/auth/register')
      // The sign-up form sends an empty phone when the field is left blank
      .send({ firstName: 'Test', lastName: 'Mail', email, phone: '', password: 'StrongPass123!' })
      .expect(201);
    await waitForMail(1);

    const link = lastLink();
    expect(link.pathname).toBe('/verify-email');
    const token = link.searchParams.get('token');
    await request(app).post('/api/auth/verify-email').send({ token }).expect(200);
    await request(app).post('/api/auth/verify-email').send({ token }).expect(400);
  });

  it('sets a new password with the link from the reset email', async () => {
    await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
    await waitForMail(2);

    const link = lastLink();
    expect(link.pathname).toBe('/reset-password');
    const token = link.searchParams.get('token');
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'BrandNew456!' })
      .expect(200);

    await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' }).expect(401);
    await request(app).post('/api/auth/login').send({ email, password: 'BrandNew456!' }).expect(200);

    // The link works once
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'Another789!' })
      .expect(400);
  });

  it('answers the same way for an unknown address, without sending mail', async () => {
    const known = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
    await waitForMail(3);
    const unknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'mailflow_nobody@example.com' })
      .expect(200);
    expect(unknown.body).toEqual(known.body);
    expect(sent).toHaveLength(3);
  });
});
