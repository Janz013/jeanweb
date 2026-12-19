const { body } = require('express-validator');
const c = require('./common');

module.exports = {
  login: [c.email(), body('password').isString().notEmpty().withMessage('Password is required'), c.bool('rememberMe').optional()],
  forgot: [c.email()],
  reset: [body('token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Invalid reset link'), c.password()],
  updateProfile: [
    c.name('firstName', 'First name').optional(),
    c.name('lastName', 'Last name').optional(),
    body('phone').optional({ values: 'null' }).trim().custom((v) => v === '' || /^\+?[\d\s\-()]{7,20}$/.test(v)).withMessage('Enter a valid phone number'),
  ],
  changePassword: [body('currentPassword').isString().notEmpty().withMessage('Current password is required'), c.password('newPassword')],
};
