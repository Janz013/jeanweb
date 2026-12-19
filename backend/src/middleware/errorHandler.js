const { Prisma } = require('@prisma/client');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

/** Map known library errors to ApiError so clients get a meaningful status. */
function normalize(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        return ApiError.conflict('A record with this value already exists', { fields: err.meta?.target });
      case 'P2003':
        return ApiError.conflict('This record is referenced by other records');
      case 'P2025':
        return ApiError.notFound('Record not found');
      default:
        return new ApiError(500, 'Database error');
    }
  }

  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? `File too large (max ${env.MAX_UPLOAD_SIZE_MB} MB)`
      : err.message;
    return ApiError.badRequest(msg);
  }

  if (err.type === 'entity.parse.failed') return ApiError.badRequest('Malformed JSON body');
  if (err.type === 'entity.too.large') return new ApiError(413, 'Request body too large');

  return new ApiError(err.statusCode || err.status || 500, err.message || 'Internal server error');
}

// eslint-disable-next-line no-unused-vars
module.exports = function errorHandler(err, req, res, _next) {
  const apiErr = normalize(err);
  const status = apiErr.statusCode >= 400 && apiErr.statusCode < 600 ? apiErr.statusCode : 500;

  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);

  res.status(status).json({
    success: false,
    // Never leak internals for 5xx in production.
    message: status >= 500 && env.isProduction ? 'Internal server error' : apiErr.message,
    ...(apiErr.details && { errors: apiErr.details }),
    ...(!env.isProduction && status >= 500 && { stack: err.stack }),
  });
};
