const authService = require('../services/authService');
const { ok } = require('../utils/respond');
const s = require('../utils/serializers');

const GENERIC_FORGOT = 'If an account exists for that email, we sent a link to reset the password.';

module.exports = {
  async login(req, res) {
    const user = await authService.login(req.data);
    authService.startSession(res, user, Boolean(req.data.rememberMe));
    ok(res, s.user(user));
  },

  async logout(req, res) {
    // Revoke server-side too (if the cookie was valid), so a stolen copy stops working.
    if (req.user) await authService.revokeSessions(req.user.id);
    authService.clearSession(res);
    ok(res, null, { message: 'Logged out' });
  },

  async me(req, res) {
    ok(res, s.user(req.user));
  },

  async updateMe(req, res) {
    const user = await authService.updateProfile(req.user.id, req.data);
    ok(res, s.user(user), { message: 'Profile updated' });
  },

  async changePassword(req, res) {
    const user = await authService.changePassword(req.user, req.data.currentPassword, req.data.newPassword);
    authService.startSession(res, user, false); // other devices are logged out; this one stays in
    ok(res, null, { message: 'Password changed' });
  },

  async forgotPassword(req, res) {
    await authService.forgotPassword(req.data.email);
    ok(res, null, { message: GENERIC_FORGOT });
  },

  async resetPassword(req, res) {
    await authService.resetPassword(req.data.token, req.data.password);
    authService.clearSession(res);
    ok(res, null, { message: 'Password updated. Please log in with your new password.' });
  },
};
