const { validationResult, matchedData } = require('express-validator');
const ApiError = require('../utils/ApiError');

/**
 * Run express-validator chains, then expose ONLY validated + sanitized fields as `req.data`
 * (body, query and params merged). Express 5's req.query is read-only, so controllers must
 * read from req.data, which also acts as a whitelist: unknown fields never reach services.
 */
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/**
 * matchedData() leaves out optional fields that were skipped, which includes a field sent as
 * null on purpose ("clear this value"). Put back exactly those explicit nulls, nothing else
 * (empty strings and absent fields stay out, as before).
 */
function withExplicitNulls(base, full) {
  if (Array.isArray(full)) return full.map((v, i) => withExplicitNulls(base?.[i], v));
  if (!isPlain(full)) return base;
  const out = isPlain(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(full)) {
    if (v === null && !(k in out)) out[k] = null;
    else if (isPlain(v) || Array.isArray(v)) {
      const merged = withExplicitNulls(out[k], v);
      if (merged !== undefined) out[k] = merged;
    }
  }
  return out;
}

const validate = (chains) => [
  ...chains,
  (req, _res, next) => {
    const result = validationResult(req);
    if (!result.isEmpty()) {
      const errors = result.array({ onlyFirstError: true }).map((e) => ({ field: e.path, message: e.msg }));
      throw ApiError.unprocessable('Please check the highlighted fields', errors);
    }
    req.data = withExplicitNulls(matchedData(req, { includeOptionals: false }), matchedData(req, { includeOptionals: true }));
    next();
  },
];

module.exports = validate;
