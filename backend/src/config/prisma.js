const { PrismaClient } = require('@prisma/client');
const env = require('./env');

// Reuse one client across nodemon reloads in development.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__prisma ||
  new PrismaClient({
    log: env.isProduction ? ['error'] : ['warn', 'error'],
  });

if (!env.isProduction) globalForPrisma.__prisma = prisma;

module.exports = prisma;
