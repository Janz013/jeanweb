const { request, app, prisma, ADMIN, loginAs } = require('./helpers');

let admin;
let original;
let originalBranding;

beforeAll(async () => {
  admin = await loginAs(ADMIN);
  original = await prisma.websiteSetting.findUnique({ where: { key: 'homepage' } });
  originalBranding = await prisma.websiteSetting.findUnique({ where: { key: 'branding' } });
});

afterAll(async () => {
  if (original) await prisma.websiteSetting.update({ where: { key: 'homepage' }, data: { value: original.value } });
  else await prisma.websiteSetting.deleteMany({ where: { key: 'homepage' } });
  if (originalBranding) await prisma.websiteSetting.update({ where: { key: 'branding' }, data: { value: originalBranding.value } });
  else await prisma.websiteSetting.deleteMany({ where: { key: 'branding' } });
});

const put = (value) => admin.put('/api/admin/settings/homepage').send(value);

describe('Home page background photos', () => {
  test('saves the photo list, keeps the other home page text, and shows it publicly', async () => {
    await put({ heroTitle: 'Hello Palawan' });
    const photos = ['https://res.cloudinary.com/demo/image/upload/v1/site/a.jpg', '/api/uploads/site/0123456789abcdef0123456789abcdef.jpg'];
    const res = await put({ heroBackgrounds: photos });
    expect(res.status).toBe(200);
    const home = (await request(app).get('/api/home')).body.data.settings.homepage;
    expect(home.heroBackgrounds).toEqual(photos);
    expect(home.heroTitle).toBe('Hello Palawan');
  });

  test('rejects links that are not uploaded photos, and more than 8 photos', async () => {
    for (const bad of [['javascript:alert(1)'], ['http://example.com/a.jpg'], [42], 'https://x.com/a.jpg']) {
      expect((await put({ heroBackgrounds: bad })).status).toBe(422);
    }
    const nine = Array.from({ length: 9 }, (_, i) => `https://res.cloudinary.com/demo/${i}.jpg`);
    expect((await put({ heroBackgrounds: nine })).status).toBe(422);
    expect((await put({ heroBackgrounds: [] })).status).toBe(200);
  });

  test('only admins can change them', async () => {
    expect((await request(app).put('/api/admin/settings/homepage').send({ heroBackgrounds: [] })).status).toBe(401);
  });
});

describe('Business logo', () => {
  test('saves an uploaded logo, removes it with null, and rejects other links', async () => {
    const logo = 'https://res.cloudinary.com/demo/image/upload/v1/site/logo.png';
    const res = await admin.put('/api/admin/settings/branding').send({ logoUrl: logo, logoSquareUrl: null });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/settings/public')).body.data.branding.logoUrl).toBe(logo);
    expect((await admin.put('/api/admin/settings/branding').send({ logoUrl: null })).status).toBe(200);
    for (const bad of ['javascript:alert(1)', 'http://example.com/a.png', 42]) {
      expect((await admin.put('/api/admin/settings/branding').send({ logoSquareUrl: bad })).status).toBe(422);
    }
  });
});
