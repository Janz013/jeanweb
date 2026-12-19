const ApiError = require('../utils/ApiError');

/** Allow only the given roles. Use after `authenticate`. */
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  if (!roles.includes(req.role)) throw ApiError.forbidden();
  next();
};

const staffOnly = authorize('ADMIN', 'STAFF');
const adminOnly = authorize('ADMIN');

module.exports = { authorize, staffOnly, adminOnly };
