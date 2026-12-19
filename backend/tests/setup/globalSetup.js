/**
 * Runs once before the whole test suite: rebuilds the TEST database from scratch
 * (drop → create → all migrations → seed). Refuses to touch anything that isn't a test DB.
 */
const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set in backend/.env');
  if (url === process.env.DATABASE_URL || !/test/i.test(url.split('/').pop())) {
    throw new Error('Refusing to run: TEST_DATABASE_URL must be a separate database whose name contains "test"');
  }

  const dbName = url.split('/').pop().split('?')[0];
  const serverUrl = url.replace(/\/[^/]+$/, '/mysql');
  const { PrismaClient } = require('@prisma/client');
  const admin = new PrismaClient({ datasources: { db: { url: serverUrl } } });
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${dbName}\``);
  await admin.$executeRawUnsafe(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.$disconnect();

  const cwd = path.join(__dirname, '..', '..');
  const env = {
    ...process.env,
    DATABASE_URL: url,
    NODE_ENV: 'test',
    SEED_ADMIN_EMAIL: 'admin@test.local',
    SEED_ADMIN_PASSWORD: 'Admin12345',
  };
  execSync('npx prisma migrate deploy', { cwd, env, stdio: 'ignore' });
  execSync('node prisma/seed.js', { cwd, env, stdio: 'ignore' });
};
