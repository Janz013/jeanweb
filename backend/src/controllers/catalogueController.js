const svc = require('../services/catalogueService');
const { ok } = require('../utils/respond');

module.exports = {
  async homepage(_req, res) {
    ok(res, await svc.homepage());
  },
  async listTours(req, res) {
    const { items, meta } = await svc.listTours(req.data);
    ok(res, items, { meta });
  },
  async getTour(req, res) {
    ok(res, await svc.getTour(req.data.slug));
  },
  async tourSchedules(req, res) {
    ok(res, await svc.tourSchedules(req.data.slug, req.data));
  },
  async listDestinations(req, res) {
    const { items, meta } = await svc.listDestinations(req.data);
    ok(res, items, { meta });
  },
  async getDestination(req, res) {
    ok(res, await svc.getDestination(req.data.slug));
  },
  async listCategories(_req, res) {
    ok(res, await svc.listCategories());
  },
  async gallery(req, res) {
    ok(res, await svc.gallery(req.data));
  },
  async publicSettings(_req, res) {
    ok(res, await svc.publicSettings());
  },
  async listReviews(req, res) {
    const { items, meta } = await svc.listReviews(req.data);
    ok(res, items, { meta });
  },
  async featuredReviews(_req, res) {
    ok(res, await svc.featuredReviews());
  },
};
