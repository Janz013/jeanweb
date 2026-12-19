/**
 * Runs before the server starts on the host (see the project's package.json "start" script).
 *
 * On the very first start, when the database has no accounts yet, it fills in the starting tours,
 * settings and the admin account (prisma/seed.js), so a brand-new website is ready to log in to.
 * After that it does nothing: running the seed again would overwrite tours you have edited.
 *
 * Needs SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (at least 12 characters) the first time, so the
 * password is never printed in the host's logs. Remove SEED_ADMIN_PASSWORD after the first start.
 */
const path = require('path');
const { spawnSync } = require('child_process');
const prisma = require('../src/config/prisma');

(async () => {
  const accounts = await prisma.user.count();
  await prisma.$disconnect();
  if (accounts > 0) return;

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    console.warn('[first-run] The database is empty. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) and redeploy to create the admin account and the starting tours.');
    return;
  }
  console.log('[first-run] Empty database: adding the starting tours, settings and the admin account…');
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'prisma', 'seed.js')], { stdio: 'inherit', cwd: path.join(__dirname, '..') });
  if (r.status !== 0) {
    console.error('[first-run] Seeding failed (see above). The website still starts.');
    return;
  }
  console.log(`[first-run] Done. Log in at /admin/login as ${email}, then delete SEED_ADMIN_PASSWORD from the host's variables.`);
})().catch((err) => {
  console.error('[first-run] Could not check the database:', err.message);
  process.exitCode = 0; // never block the website from starting
});
