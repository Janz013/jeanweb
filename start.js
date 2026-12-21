/**
 * One file that starts the whole website, for hosts where you pick an "entry file" instead of a
 * start command (e.g. Hostinger web hosting → Node.js app → Entry file: start.js).
 * Same steps as `npm start` in this folder:
 *   1. update the database tables (prisma migrate deploy),
 *   2. on a brand-new database, add the starting tours and the admin account (backend/scripts/first-run.js),
 *   3. start the server (backend/server.js), which also serves the built website.
 * Build first with `npm run build` in this folder.
 */
const path = require('path');
const { spawnSync } = require('child_process');

const backend = path.join(__dirname, 'backend');

function step(label, args) {
  const r = spawnSync(process.execPath, args, { cwd: backend, stdio: 'inherit', env: process.env });
  if (r.status !== 0) {
    console.error(`[start] ${label} failed (exit code ${r.status ?? r.signal}). The website was not started.`);
    process.exit(1);
  }
}

let prismaCli;
try {
  prismaCli = require.resolve('prisma/build/index.js', { paths: [backend] });
} catch {
  console.error('[start] The Prisma tool is missing. Run `npm run build` in the project folder first.');
  process.exit(1);
}

step('Updating the database', [prismaCli, 'migrate', 'deploy']);
step('First-run check', [path.join(backend, 'scripts', 'first-run.js')]);

process.chdir(backend);
require(path.join(backend, 'server.js'));
