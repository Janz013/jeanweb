/** Hosting settings: email through Resend's HTTPS API, and the website address on Railway. */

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
    const { env, mailer } = loadWith({ RESEND_API_KEY: 're_test_123', MAIL_FROM: 'Sunrise Tours <bookings@sunrise.example>', MAIL_REPLY_TO: 'office@example.com' });
    expect(env.emailProvider).toBe('resend');
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 'em_1' }) });

    const info = await mailer.sendMail({ to: 'guest@example.com', subject: 'Hello', html: '<p>Hi</p>', text: 'Hi' });

    expect(info.messageId).toBe('em_1');
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_123');
    expect(JSON.parse(init.body)).toEqual({ from: 'Sunrise Tours <bookings@sunrise.example>', to: ['guest@example.com'], subject: 'Hello', html: '<p>Hi</p>', text: 'Hi', reply_to: 'office@example.com' });
  });

  it('reports why Resend refused, without the key', async () => {
    const { mailer } = loadWith({ RESEND_API_KEY: 're_secret_456' });
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, statusText: 'Forbidden', json: async () => ({ message: 'The sunrise.example domain is not verified.' }) });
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

describe('Website address on Railway', () => {
  it('allows the Railway address and uses it in email links until CLIENT_URL is set', () => {
    const { env } = loadWith({ RAILWAY_PUBLIC_DOMAIN: 'tours-production.up.railway.app', CLIENT_URL: '', CLIENT_URLS: '' });
    expect(env.CLIENT_URL).toBe('https://tours-production.up.railway.app');
    expect(env.CLIENT_URLS).toContain('https://tours-production.up.railway.app');
  });

  it('keeps your own domain for links, and still allows the Railway address', () => {
    const { env } = loadWith({ RAILWAY_PUBLIC_DOMAIN: 'tours-production.up.railway.app', CLIENT_URL: 'https://www.sunrisetours.com/', CLIENT_URLS: 'https://sunrisetours.com' });
    expect(env.CLIENT_URL).toBe('https://www.sunrisetours.com');
    expect(env.CLIENT_URLS).toEqual(expect.arrayContaining(['https://sunrisetours.com', 'https://www.sunrisetours.com', 'https://tours-production.up.railway.app']));
  });
});
