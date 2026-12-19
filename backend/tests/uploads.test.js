const fs = require('fs');
const path = require('path');
const { request, app, ADMIN, loginAs, seededPackage } = require('./helpers');

// 1×1 transparent PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});

describe('Image uploads without Cloudinary (development)', () => {
  test('saved on this computer, served back, and removed when deleted', async () => {
    const pkg = await seededPackage();
    const res = await admin.post(`/api/admin/tours/${pkg.id}/images`).attach('images', PNG, { filename: 'my beach photo.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    const [img] = res.body.data;
    expect(img.url).toMatch(/^\/api\/uploads\/tours\/[a-f0-9]{32}\.png$/); // random name, never the uploaded file name
    const file = path.join(process.env.UPLOAD_DIR, 'tours', path.basename(img.url));
    expect(fs.existsSync(file)).toBe(true);

    const served = await request(app).get(img.url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(served.headers['x-content-type-options']).toBe('nosniff');

    expect((await admin.delete(`/api/admin/images/tour/${img.id}`)).status).toBeLessThan(300);
    expect(fs.existsSync(file)).toBe(false);
    expect((await request(app).get(img.url)).status).toBe(404);
  });

  test('cannot read files outside the uploads folder', async () => {
    for (const url of ['/api/uploads/../../.env', '/api/uploads/%2e%2e/%2e%2e/.env', '/api/uploads/.env', '/api/uploads/tours/']) {
      const res = await request(app).get(url);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.text).not.toMatch(/JWT_SECRET|DATABASE_URL/);
    }
  });
});
