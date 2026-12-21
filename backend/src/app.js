const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const { rateLimit } = require('express-rate-limit');

const env = require('./config/env');
const routes = require('./routes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// Behind Render/Railway/NGINX the client IP comes from X-Forwarded-For.
if (env.isProduction) app.set('trust proxy', 1);

// The website (built React app) also loads Google Fonts and photos from Cloudinary or other https links.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'style-src': ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
      },
    },
  })
);
app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin / server-to-server requests (no Origin header) and the allow-list.
      if (!origin || env.CLIENT_URLS.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
if (!env.isProduction && env.NODE_ENV !== 'test') app.use(morgan('dev'));

// Development without Cloudinary: serve the images saved in backend/uploads.
if (env.localUploads) {
  app.use(
    '/api/uploads',
    helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }),
    express.static(env.UPLOAD_DIR, { index: false, dotfiles: 'deny', fallthrough: false, maxAge: '7d', immutable: true })
  );
}

app.use('/api', routes);

// One server for everything in production: the API under /api and the website for every other
// address (frontend/dist, built by `npm run build` in the project folder). SERVE_FRONTEND=true
// does the same on your own computer after a build.
const WEB_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
const serveWebsite = env.NODE_ENV !== 'test' && (env.isProduction || process.env.SERVE_FRONTEND === 'true') && fs.existsSync(path.join(WEB_DIST, 'index.html'));
if (serveWebsite) {
  // Built files have a content hash in their name, so they can be cached for a long time.
  app.use('/assets', express.static(path.join(WEB_DIST, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  // The logos are shown inside emails, which mail apps open from their own address.
  app.use('/brand', helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }));
  app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
  // Any other page (/tours/…, /admin/…) is handled by the React app; index.html is never cached
  // so visitors get a new version right after a deploy.
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(WEB_DIST, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
