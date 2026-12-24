const { query, param } = require('express-validator');
const c = require('./common');

const slug = (field = 'slug') => param(field).isSlug().withMessage('Invalid address');

module.exports = {
  slug: [slug()],
  listTours: [
    ...c.pageQuery,
    query('q').optional().isString().trim().isLength({ max: 100 }),
    query('destination').optional().isSlug(),
    query('category').optional().isSlug(),
    query('minPrice').optional().isFloat({ min: 0 }).toFloat(),
    query('maxPrice').optional().isFloat({ min: 0 }).toFloat(),
    query('minDays').optional().isInt({ min: 1 }).toInt(),
    query('maxDays').optional().isInt({ min: 1 }).toInt(),
    c.dateYmd('date', 'Date', query).optional(),
    query('available').optional().isBoolean().toBoolean(),
    query('featured').optional().isBoolean().toBoolean(),
    query('kind').optional().isIn(['TOUR', 'VAN']),
    query('sort').optional().isIn(['newest', 'price_asc', 'price_desc', 'duration_asc', 'duration_desc', 'featured', 'popular']),
  ],
  tourSchedules: [slug(), c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional()],
  listDestinations: [
    ...c.pageQuery,
    query('q').optional().isString().trim().isLength({ max: 100 }),
    query('region').optional().isString().trim().isLength({ max: 100 }),
    query('featured').optional().isBoolean().toBoolean(),
  ],
  gallery: [query('destination').optional().isSlug(), query('tour').optional().isSlug()],
  listReviews: [...c.pageQuery, query('tour').optional().isSlug()],
};
