// Runs in every test file before any app module loads: point Prisma at the TEST database.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_NOTIFY_EMAILS = 'agency@test.local';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SMTP_HOST = ''; // never send real email from tests
process.env.CLOUDINARY_CLOUD_NAME = ''; // uploads go to a temporary folder, never to Cloudinary
process.env.UPLOAD_DIR = path.join(require('os').tmpdir(), 'tours-test-uploads');
