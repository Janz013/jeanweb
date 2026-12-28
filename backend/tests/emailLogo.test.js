// The agency logo loads from the website (no attachment); without a public https address it travels inside the email. Nothing is sent: fetch is faked.
const mailer = require('../src/config/mailer');

describe('email logo', () => {
  let fetchSpy;
  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    fetchSpy.mockRestore();
  });

  test('the email frame loads the logo from the website, with no attachment', async () => {
    // A fresh copy of the email code, as on the live website (https address).
    const before = process.env.CLIENT_URL;
    process.env.CLIENT_URL = 'https://youragency.com';
    const sent = [];
    try {
      let liveMailer;
      let liveEmail;
      jest.isolateModules(() => {
        liveMailer = require('../src/config/mailer');
        liveEmail = require('../src/services/emailService');
      });
      const spy = jest.spyOn(liveMailer, 'sendMail').mockImplementation(async (m) => sent.push(m));
      try {
        await liveEmail.guestTrackingLink({ contactName: 'Ana', contactEmail: 'ana.logo@e2e.example.com', referenceNo: 'BKG-261220-ABCDEF' }, 'tok');
      } finally {
        spy.mockRestore();
      }
    } finally {
      if (before === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = before;
    }
    expect(sent[0].html).toContain('src="https://youragency.com/brand/logo-email.png"');
    expect(sent[0].html).not.toContain('cid:');
    expect(mailer.inlineImages(sent[0].html)).toHaveLength(0);
  });

  test('without a public https address (local testing) the logo travels inside the email', async () => {
    const emailService = require('../src/services/emailService');
    const sent = [];
    const spy = jest.spyOn(mailer, 'sendMail').mockImplementation(async (m) => sent.push(m));
    try {
      await emailService.guestTrackingLink({ contactName: 'Ana', contactEmail: 'ana.logo@e2e.example.com', referenceNo: 'BKG-261220-ABCDEF' }, 'tok');
    } finally {
      spy.mockRestore();
    }
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain('src="cid:travel-logo"');
    expect(mailer.inlineImages('<img src="cid:travel-logo">')).toHaveLength(1);
    expect(mailer.inlineImages('<p>no logo</p>')).toHaveLength(0);
  });

  test('Resend gets the logo as an inline attachment', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ id: 'abc' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await mailer.sendWithResend({ to: 'ana@example.com', subject: 'S', html: '<img src="cid:travel-logo">', text: 'S' });
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(body.attachments).toEqual([{ filename: 'logo.png', content: expect.stringMatching(/^iVBORw0KGgo/), content_type: 'image/png', content_id: 'travel-logo' }]);
  });

  test('Gmail gets the logo as an inline part of the message', async () => {
    fetchSpy.mockImplementation(async (url) =>
      String(url).includes('oauth2')
        ? new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 })
        : new Response(JSON.stringify({ id: 'g1' }), { status: 200 }),
    );
    await mailer.sendWithGmail({ to: 'ana@example.com', subject: 'S', html: '<img src="cid:travel-logo">', text: 'S' });
    const send = fetchSpy.mock.calls.find(([url]) => String(url).includes('gmail.googleapis.com'));
    const raw = Buffer.from(JSON.parse(send[1].body).raw, 'base64url').toString();
    expect(raw).toMatch(/multipart\/related/);
    expect(raw).toMatch(/Content-ID: <travel-logo>/);
    expect(raw).toMatch(/Content-Disposition: inline/);
  });
});
