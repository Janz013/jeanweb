const { body, query, param } = require('express-validator');

const PASSWORD_RULE = 'Password must be at least 10 characters and include a letter and a number';

const email = (field = 'email', loc = body) =>
  loc(field).trim().notEmpty().withMessage('Email is required').bail().isEmail().withMessage('Enter a valid email address').bail().isLength({ max: 191 }).normalizeEmail({ gmail_remove_dots: false, gmail_remove_subaddress: false, gmail_convert_googlemaildotcom: false, outlookdotcom_remove_subaddress: false, yahoo_remove_subaddress: false, icloud_remove_subaddress: false });

const password = (field = 'password') =>
  body(field)
    .isString()
    .isLength({ min: 10, max: 72 })
    .withMessage(PASSWORD_RULE)
    .bail()
    .matches(/[A-Za-z]/)
    .withMessage(PASSWORD_RULE)
    .bail()
    .matches(/\d/)
    .withMessage(PASSWORD_RULE);

const name = (field, label, loc = body) =>
  loc(field).trim().notEmpty().withMessage(`${label} is required`).bail().isLength({ max: 100 }).withMessage(`${label} is too long`);

// PH mobile/landline or international: digits, spaces, +, -, ( ) ; 7–20 chars
const phone = (field = 'phone', loc = body) =>
  loc(field).trim().matches(/^\+?[\d\s\-()]{7,20}$/).withMessage('Enter a valid phone number');

const idParam = (field = 'id') => param(field).isInt({ min: 1 }).withMessage('Invalid id').toInt();

const pageQuery = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

const optionalText = (field, max, loc = body) => loc(field).optional({ values: 'null' }).isString().trim().isLength({ max }).withMessage(`Must be ${max} characters or fewer`);

const requiredText = (field, label, max, loc = body) =>
  loc(field).isString().withMessage(`${label} is required`).trim().notEmpty().withMessage(`${label} is required`).bail().isLength({ max }).withMessage(`${label} must be ${max} characters or fewer`);

const dateYmd = (field, label, loc = body) =>
  loc(field).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage(`${label} must be a date (YYYY-MM-DD)`);

const money = (field, label, loc = body) =>
  loc(field)
    .custom((v) => /^\d{1,10}(\.\d{1,2})?$/.test(String(v)) && Number(v) >= 0)
    .withMessage(`${label} must be a valid amount (up to 2 decimals)`)
    .customSanitizer((v) => Number(v).toFixed(2));

const bool = (field, loc = body) => loc(field).isBoolean().withMessage('Must be true or false').toBoolean();

module.exports = { email, password, name, phone, idParam, pageQuery, optionalText, requiredText, dateYmd, money, bool, PASSWORD_RULE };
