const { request, app, prisma, ADMIN, loginAs, createUser, newStaffUser, captureEmails, flush } = require('./helpers');

afterAll(() => prisma.$disconnect());

describe('Auth (staff and admins only; the public books as guests)', () => {
  test('there is no public sign-up', async () => {
    const res = await request(app).post('/api/auth/register').send({ firstName: 'Ana', lastName: 'Santos', email: 'ana@example.com', password: 'Secret123' });
    expect(res.status).toBe(404);
    expect(await prisma.user.count({ where: { email: 'ana@example.com' } })).toBe(0);
  });

  test('login sets an httpOnly SameSite=Lax cookie and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/login').send(ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: ADMIN.email, role: 'ADMIN' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|\$2b\$/);
    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/tt_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  test('wrong password and unknown email get the same generic message', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'nope-nope1' });
    const missing = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'nope-nope1' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body.message).toBe(missing.body.message); // no user enumeration
  });

  test('leftover CUSTOMER accounts cannot log in, keep a session, or reset a password', async () => {
    const { user, password } = await createUser('CUSTOMER');
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Incorrect email or password'); // same as a wrong password

    // A session cookie issued before the change is ignored.
    const jwt = require('jsonwebtoken');
    const env = require('../src/config/env');
    const token = jwt.sign({ sub: String(user.id), tv: user.tokenVersion }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
    expect((await request(app).get('/api/auth/me').set('Cookie', `tt_session=${token}`)).status).toBe(401);

    const mail = captureEmails();
    try {
      await request(app).post('/api/auth/forgot-password').send({ email: user.email });
      await flush();
      expect(mail.sent.filter((m) => m.to === user.email)).toHaveLength(0);
    } finally {
      mail.restore();
    }
  });

  test('email is case-insensitive', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: ADMIN.email.toUpperCase(), password: ADMIN.password });
    expect(res.status).toBe(200);
  });

  test('"remember me" issues a 30-day cookie; normal login a 1-day cookie', async () => {
    const short = await request(app).post('/api/auth/login').send(ADMIN);
    const long = await request(app).post('/api/auth/login').send({ ...ADMIN, rememberMe: true });
    const maxAge = (r) => Number(/Max-Age=(\d+)/.exec(r.headers['set-cookie'][0])[1]);
    expect(maxAge(short)).toBe(86400);
    expect(maxAge(long)).toBe(30 * 86400);
  });

  test('/me requires login; a forged or tampered token is rejected', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const forged = await request(app).get('/api/auth/me').set('Cookie', 'tt_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIiwidHYiOjB9.bad');
    expect(forged.status).toBe(401);
  });

  test('logout revokes the session server-side (stolen cookie stops working)', async () => {
    const { agent } = await newStaffUser();
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    // Simulate an attacker who copied the cookie before logout.
    const stolen = agent.jar.getCookie('tt_session', { domain: '127.0.0.1', path: '/', secure: false, script: false });
    await agent.post('/api/auth/logout');
    const replay = await request(app).get('/api/auth/me').set('Cookie', `tt_session=${stolen?.value}`);
    expect(replay.status).toBe(401);
  });

  test('deactivated staff cannot log in, and existing sessions stop working', async () => {
    const { agent, user, password } = await newStaffUser();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: user.email, password })).status).toBe(403);
  });

  test('profile update changes only allowed fields', async () => {
    const { agent, user } = await newStaffUser();
    const res = await agent.patch('/api/auth/me').send({ firstName: 'Maria', phone: '0917 123 4567', email: 'hijack@example.com', status: 'ACTIVE', role: 'ADMIN' });
    expect(res.status).toBe(200);
    expect(res.body.data.firstName).toBe('Maria');
    expect(res.body.data.email).toBe(user.email);
    expect(res.body.data.role).toBe('STAFF');
  });

  test('change password: needs the current password, keeps this session, logs out other sessions', async () => {
    const { agent, user, password } = await newStaffUser();
    const other = await loginAs({ email: user.email, password });
    const bad = await agent.patch('/api/auth/me/password').send({ currentPassword: 'wrong-pass1', newPassword: 'NewPass123' });
    expect(bad.status).toBe(400);
    const good = await agent.patch('/api/auth/me/password').send({ currentPassword: password, newPassword: 'NewPass123' });
    expect(good.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await other.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: user.email, password: 'NewPass123' })).status).toBe(200);
  });

  test('forgot/reset password: generic response, emailed one-time link, token works once', async () => {
    const { user } = await createUser('STAFF');
    const mail = captureEmails();
    try {
      const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
      const known = await request(app).post('/api/auth/forgot-password').send({ email: user.email });
      expect(unknown.status).toBe(200);
      expect(known.body.message).toBe(unknown.body.message);
      await flush();
      const msg = mail.sent.find((m) => m.to === user.email && /Reset/.test(m.subject));
      expect(msg).toBeTruthy();
      const token = decodeURIComponent(/token=([^"&]+)/.exec(msg.html)[1]);

      const stored = await prisma.user.findUnique({ where: { id: user.id } });
      expect(stored.resetTokenHash).not.toBe(token); // only the hash is stored

      const reset = await request(app).post('/api/auth/reset-password').send({ token, password: 'Reset12345' });
      expect(reset.status).toBe(200);
      const again = await request(app).post('/api/auth/reset-password').send({ token, password: 'Reset56789' });
      expect(again.status).toBe(400);
      expect((await request(app).post('/api/auth/login').send({ email: user.email, password: 'Reset12345' })).status).toBe(200);
    } finally {
      mail.restore();
    }
  });

  test('expired reset token is rejected', async () => {
    const { user } = await createUser('STAFF');
    const { sha256 } = require('../src/utils/tokens');
    await prisma.user.update({ where: { id: user.id }, data: { resetTokenHash: sha256('expired-token-value-123456'), resetTokenExpiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app).post('/api/auth/reset-password').send({ token: 'expired-token-value-123456', password: 'Reset12345' });
    expect(res.status).toBe(400);
  });

  test('seeded admin can log in and has the ADMIN role', async () => {
    const agent = await loginAs(ADMIN);
    const me = await agent.get('/api/auth/me');
    expect(me.body.data.role).toBe('ADMIN');
  });
});
