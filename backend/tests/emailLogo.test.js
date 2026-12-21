// The agency logo travels inside every email, so inboxes that hide web pictures still show it. Nothing is sent: fetch is faked.
const mailer = require('../src/config/mailer');

describe('email logo', () => {
  let fetchSpy;
  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    fetchSpy.mockRestore();
  });

  test('the email frame points at the inline logo', async () => {
    const emailService = require('../src/services/emailService');
    const sent = [];
    const spy = jest.spyOn(mailer, 'sendMail').mockImplementation(async (m) => sent.push(m));
    try {
      await emailService.guestTrackingLink({ contactName: 'Ana', contactEmail: 'ana.logo@e2e.example.com', referenceNo: 'OIP-261220-ABCDEF' }, 'tok');
    } finally {
      spy.mockRestore();
    }
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain('src="cid:onit-logo"');
    expect(mailer.inlineImages('<img src="cid:onit-logo">')).toHaveLength(1);
    expect(mailer.inlineImages('<p>no logo</p>')).toHaveLength(0);
  });

  test('Resend gets the logo as an inline attachment', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ id: 'abc' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await mailer.sendWithResend({ to: 'ana@example.com', subject: 'S', html: '<img src="cid:onit-logo">', text: 'S' });
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(body.attachments).toEqual([{ filename: 'logo.png', content: expect.stringMatching(/^iVBORw0KGgo/), content_type: 'image/png', content_id: 'onit-logo' }]);
  });

  test('Gmail gets the logo as an inline part of the message', async () => {
    fetchSpy.mockImplementation(async (url) =>
      String(url).includes('oauth2')
        ? new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 })
        : new Response(JSON.stringify({ id: 'g1' }), { status: 200 }),
    );
    await mailer.sendWithGmail({ to: 'ana@example.com', subject: 'S', html: '<img src="cid:onit-logo">', text: 'S' });
    const send = fetchSpy.mock.calls.find(([url]) => String(url).includes('gmail.googleapis.com'));
    const raw = Buffer.from(JSON.parse(send[1].body).raw, 'base64url').toString();
    expect(raw).toMatch(/multipart\/related/);
    expect(raw).toMatch(/Content-ID: <onit-logo>/);
    expect(raw).toMatch(/Content-Disposition: inline/);
  });
});
