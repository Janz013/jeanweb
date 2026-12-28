/**
 * Database backup: writes a full SQL dump to backups/ and keeps the newest 14.
 *
 *   npm run backup                  (uses DATABASE_URL from .env)
 *   npm run backup -- D:\backups    (another folder, e.g. an external drive or synced folder)
 *
 * Needs `mysqldump` (comes with MySQL and XAMPP). If it is not on PATH, set MYSQLDUMP_PATH in .env,
 * e.g. MYSQLDUMP_PATH=C:\xampp\mysql\bin\mysqldump.exe
 * Restore with: mysql -u USER -p DATABASE < backups/travel-YYYY-MM-DD_HHMM.sql
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const KEEP = 14;

function parseUrl(raw) {
  if (!raw) throw new Error('DATABASE_URL is not set in backend/.env');
  const u = new URL(raw);
  if (!/^mysql/.test(u.protocol)) throw new Error('DATABASE_URL must be a mysql:// URL');
  return { host: u.hostname, port: u.port || '3306', user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: u.pathname.replace(/^\//, '').split('?')[0] };
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

async function main() {
  const db = parseUrl(process.env.DATABASE_URL);
  const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'backups'));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `travel-${stamp()}.sql`);
  const bin = process.env.MYSQLDUMP_PATH || 'mysqldump';
  const args = ['-h', db.host, '-P', db.port, '-u', db.user, '--single-transaction', '--routines', '--triggers', '--default-character-set=utf8mb4', db.database];

  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(file);
    // The password goes through the environment, never the command line (other users could see it there).
    const child = spawn(bin, args, { env: { ...process.env, MYSQL_PWD: db.password } });
    let err = '';
    child.stdout.pipe(out);
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`mysqldump not found. Set MYSQLDUMP_PATH in backend/.env (for XAMPP: C:\\xampp\\mysql\\bin\\mysqldump.exe).`) : e));
    child.on('close', (code) => (code === 0 ? out.end(resolve) : reject(new Error(err.trim() || `mysqldump exited with ${code}`))));
  }).catch((e) => {
    fs.rmSync(file, { force: true });
    throw e;
  });

  const size = fs.statSync(file).size;
  if (size < 1000) throw new Error(`Backup looks empty (${size} bytes): ${file}`);
  const old = fs.readdirSync(dir).filter((f) => /^travel-.*\.sql$/.test(f)).sort().reverse().slice(KEEP);
  old.forEach((f) => fs.rmSync(path.join(dir, f)));
  console.log(`Backup saved: ${file} (${(size / 1024).toFixed(0)} KB)${old.length ? `; removed ${old.length} older backup(s)` : ''}`);
}

main().catch((e) => {
  console.error(`Backup FAILED: ${e.message}`);
  process.exit(1);
});
