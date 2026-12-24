const { Router } = require('express');
const ctrl = require('../controllers/catalogueController');
const v = require('../validators/catalogue');
const validate = require('../middleware/validate');

const r = Router();

r.get('/home', ctrl.homepage);
r.get('/tours', validate(v.listTours), ctrl.listTours);
r.get('/tours/:slug', validate(v.slug), ctrl.getTour);
r.get('/tours/:slug/schedules', validate(v.tourSchedules), ctrl.tourSchedules);
r.get('/destinations', validate(v.listDestinations), ctrl.listDestinations);
r.get('/destinations/:slug', validate(v.slug), ctrl.getDestination);
r.get('/categories', ctrl.listCategories);
r.get('/gallery', validate(v.gallery), ctrl.gallery);
r.get('/settings/public', ctrl.publicSettings);
r.get('/reviews', validate(v.listReviews), ctrl.listReviews);
r.get('/reviews/featured', ctrl.featuredReviews);

module.exports = r;
