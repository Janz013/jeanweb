const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Memory storage only: files go straight to Cloudinary, never to the API server's disk. */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(ApiError.badRequest('Only JPG, PNG or WebP images are allowed'));
    cb(null, true);
  },
});

/**
 * Check the file's real signature (magic bytes), not just the claimed MIME type.
 * Use after upload.single / upload.array.
 */
function verifyImageSignature(req, _res, next) {
  const files = req.files ?? (req.file ? [req.file] : []);
  for (const f of files) {
    const b = f.buffer;
    const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const isPng = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp = b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) throw ApiError.badRequest(`"${f.originalname}" is not a valid image file`);
  }
  next();
}

module.exports = { upload, verifyImageSignature };
