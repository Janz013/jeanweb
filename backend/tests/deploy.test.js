/** Hosting settings: email through Resend's or Gmail's HTTPS API, and the website address on Railway. */

/** Loads env + mailer fresh with these environment variables set. */
function loadWith(vars) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  let mods;
  jest.isolateModules(() => {
    mods = { env: require('../src/config/env'), mailer: require('../src/config/mailer') };
  });
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return mods;
}

describe('Email through Resend', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('sends with the API key, the sender and the reply-to address', async () => {
    const { env, mailer } = loadWith({ RESEND_API_KEY: 're_test_123', MAIL_FROM: 'On-It Palawan <bookings@onit.example>', MAIL_REPLY_TO: 'office@example.com' });
    expect(env.emailProvider).toBe('resend');
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 'em_1' }) });

    const info = await mailer.sendMail({ to: 'guest@example.com', subject: 'Hello', html: '<p>Hi</p>', text: 'Hi' });

    expect(info.messageId).toBe('em_1');
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_123');
    expect(JSON.parse(init.body)).toEqual({ from: 'On-It Palawan <bookings@onit.example>', to: ['guest@example.com'], subject: 'Hello', html: '<p>Hi</p>', text: 'Hi', reply_to: 'office@example.com' });
  });

  it('sends file attachments (a payment screenshot) as base64', async () => {
    const { mailer } = loadWith({ RESEND_API_KEY: 're_test_123' });
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 'em_2' }) });
    const content = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    await mailer.sendMail({ to: 'office@example.com', subject: 'Payment', html: '<p>Hi</p>', text: 'Hi', attachments: [{ filename: 'payment-OIP-1.png', contentType: 'image/png', content }] });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).attachments).toEqual([{ filename: 'payment-OIP-1.png', content: content.toString('base64'), content_type: 'image/png' }]);
  });

  it('reports why Resend refused, without the key', async () => {
    const { mailer } = loadWith({ RESEND_API_KEY: 're_secret_456' });
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, statusText: 'Forbidden', json: async () => ({ message: 'The onit.example domain is not verified.' }) });
    const err = await mailer.sendMail({ to: 'guest@example.com', subject: 'Hello', text: 'Hi' }).catch((e) => e);
    expect(err.code).toBe('RESEND_403');
    expect(err.message).toContain('not verified');
    expect(err.message).not.toContain('re_secret_456');
  });

  it('uses SMTP when there is no Resend key', () => {
    const { env } = loadWith({ RESEND_API_KEY: '', SMTP_HOST: 'smtp.example.com', SMTP_USER: 'me@example.com' });
    expect(env.emailProvider).toBe('smtp');
  });
});

describe('Email through the Gmail API (no domain needed)', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const GMAIL = { RESEND_API_KEY: '', SMTP_HOST: '', GMAIL_USER: 'onit.office@gmail.com', GMAIL_CLIENT_ID: 'cid.apps.googleusercontent.com', GMAIL_CLIENT_SECRET: 'gsecret_789', GMAIL_REFRESH_TOKEN: '1//refresh_abc', MAIL_FROM: 'On-It Palawan Travel and Tours <no-reply@example.com>', MAIL_REPLY_TO: 'office@example.com' };
  const tokenOk = () => ({ ok: true, status: 200, json: async () => ({ access_token: 'ya29.token', expires_in: 3599 }) });
  const sendOk = (id = 'gm_1') => ({ ok: true, status: 200, json: async () => ({ id }) });

  it('is chosen when the four GMAIL_ settings are present (Resend still wins if set)', () => {
    expect(loadWith(GMAIL).env.emailProvider).toBe('gmail');
    expect(loadWith({ ...GMAIL, GMAIL_REFRESH_TOKEN: '' }).env.emailProvider).toBe(null);
    expect(loadWith({ ...GMAIL, RESEND_API_KEY: 're_1' }).env.emailProvider).toBe('resend');
    expect(loadWith({ ...GMAIL, GMAIL_USER: '', SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@gmail.com' }).env.emailProvider).toBe('smtp');
  });

  it('sends a proper email as the Gmail address, with the business name and reply-to', async () => {
    const { mailer } = loadWith(GMAIL);
    global.fetch = jest.fn().mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk('gm_1'));
    const info = await mailer.sendMail({ to: 'guest@example.com', subject: 'Reservation confirmed', html: '<p>See you soon</p>', text: 'See you soon' });
    expect(info.messageId).toBe('gm_1');

    const [tokenUrl, tokenInit] = global.fetch.mock.calls[0];
    expect(tokenUrl).toBe('https://oauth2.googleapis.com/token');
    expect(Object.fromEntries(new URLSearchParams(tokenInit.body.toString()))).toEqual({ client_id: 'cid.apps.googleusercontent.com', client_secret: 'gsecret_789', refresh_token: '1//refresh_abc', grant_type: 'refresh_token' });

    const [sendUrl, sendInit] = global.fetch.mock.calls[1];
    expect(sendUrl).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(sendInit.headers.Authorization).toBe('Bearer ya29.token');
    const mime = Buffer.from(JSON.parse(sendInit.body).raw, 'base64url').toString('utf8');
    expect(mime).toMatch(/^From: "On-It Palawan Travel and Tours" <onit\.office@gmail\.com>\r?$/m);
    expect(mime).toMatch(/^To: guest@example\.com\r?$/m);
    expect(mime).toMatch(/^Reply-To: office@example\.com\r?$/m);
    expect(mime).toMatch(/^Subject: Reservation confirmed\r?$/m);
    expect(mime).toContain('See you soon');
  });

  it('attaches files (a payment screenshot) to the message', async () => {
    const { mailer } = loadWith(GMAIL);
    global.fetch = jest.fn().mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(sendOk('gm_2'));
    const content = Buffer.from('fake-png-bytes');
    await mailer.sendMail({ to: 'office@example.com', subject: 'Payment', html: '<p>Hi</p>', text: 'Hi', attachments: [{ filename: 'payment-OIP-1.png', contentType: 'image/png', content }] });
    const mime = Buffer.from(JSON.parse(global.fetch.mock.calls[1][1].body).raw, 'base64url').toString('utf8');
    expect(mime).toMatch(/Content-Type: image\/png; name=payment-OIP-1\.png/);
    expect(mime).toMatch(/Content-Disposition: attachment; filename=payment-OIP-1\.png/);
    expect(mime).toContain(content.toString('base64'));
  });

  it('reuses the access token, and gets a new one once if Google says it was revoked', async () => {
    const { mailer } = loadWith(GMAIL);
    global.fetch = jest.fn()
      .mockResolvedValueOnce(tokenOk())
      .mockResolvedValueOnce(sendOk('a'))
      .mockResolvedValueOnce(sendOk('b')) // second email: no new token needed
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ error: { message: 'Invalid Credentials' } }) })
      .mockResolvedValueOnce(tokenOk())
      .mockResolvedValueOnce(sendOk('c'));
    await mailer.sendMail({ to: 'a@example.com', subject: 'A', text: 'a' });
    await mailer.sendMail({ to: 'b@example.com', subject: 'B', text: 'b' });
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect((await mailer.sendMail({ to: 'c@example.com', subject: 'C', text: 'c' })).messageId).toBe('c');
    expect(global.fetch.mock.calls.map(([u]) => u.includes('token') ? 'token' : 'send')).toEqual(['token', 'send', 'send', 'send', 'token', 'send']);
  });

  it('explains a revoked sign-in without showing any secret', async () => {
    const { mailer } = loadWith(GMAIL);
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }) });
    const err = await mailer.sendMail({ to: 'guest@example.com', subject: 'Hello', text: 'Hi' }).catch((e) => e);
    expect(err.code).toBe('GMAIL_INVALID_GRANT');
    expect(err.message).toContain('expired or revoked');
    for (const secret of ['gsecret_789', '1//refresh_abc', 'ya29']) expect(err.message).not.toContain(secret);
  });

  it('reports a Gmail outage as an error, which the email service logs instead of failing the reservation', async () => {
    const { mailer } = loadWith(GMAIL);
    global.fetch = jest.fn().mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable', json: async () => ({}) });
    const err = await mailer.sendMail({ to: 'guest@example.com', subject: 'Hello', text: 'Hi' }).catch((e) => e);
    expect(err.code).toBe('GMAIL_503'); // the email service catches this and logs it; see emailService.dispatch
  });
});

describe('Website address on Railway', () => {
  it('allows the Railway address and uses it in email links until CLIENT_URL is set', () => {
    const { env } = loadWith({ RAILWAY_PUBLIC_DOMAIN: 'onit-production.up.railway.app', CLIENT_URL: '', CLIENT_URLS: '' });
    expect(env.CLIENT_URL).toBe('https://onit-production.up.railway.app');
    expect(env.CLIENT_URLS).toContain('https://onit-production.up.railway.app');
  });

  it('keeps your own domain for links, and still allows the Railway address', () => {
    const { env } = loadWith({ RAILWAY_PUBLIC_DOMAIN: 'onit-production.up.railway.app', CLIENT_URL: 'https://www.onitpalawan.com/', CLIENT_URLS: 'https://onitpalawan.com' });
    expect(env.CLIENT_URL).toBe('https://www.onitpalawan.com');
    expect(env.CLIENT_URLS).toEqual(expect.arrayContaining(['https://onitpalawan.com', 'https://www.onitpalawan.com', 'https://onit-production.up.railway.app']));
  });
});
