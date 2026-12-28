// Runs in every test file before any app module loads: point Prisma at the TEST database.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ADMIN_NOTIFY_EMAILS = 'agency@test.local';
process.env.CLIENT_URL = 'http://localhost:5173';
// Never send real email from tests: switch off every way the mailer could send (SMTP, Resend, Gmail API).
for (const k of ['SMTP_HOST', 'RESEND_API_KEY', 'GMAIL_USER', 'GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN']) process.env[k] = '';
process.env.CLOUDINARY_CLOUD_NAME = ''; // uploads go to a temporary folder, never to Cloudinary
process.env.UPLOAD_DIR = path.join(require('os').tmpdir(), 'travel-test-uploads');
