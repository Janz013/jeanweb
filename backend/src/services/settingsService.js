const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const activity = require('./activityLogService');
const upload = require('./uploadService');
const { isWiseLink } = require('../utils/wiseLink');

/** Keys the admin can edit. Each value is a JSON object (structure validated loosely per key). */
const EDITABLE = {
  company: ['name', 'shortName', 'tagline', 'email', 'phone', 'businessHours', 'address', 'city', 'country', 'currency', 'currencySymbol', 'mapEmbedUrl', 'mapUrl', 'exchangeRates'],
  social: ['facebook', 'instagram', 'tiktok', 'youtube', 'messenger', 'whatsapp', 'viber'],
  branding: ['logoUrl', 'logoSquareUrl', 'colors'],
  about: ['background', 'history', 'mission', 'vision', 'services', 'whyChooseUs', 'imageUrl'],
  homepage: ['heroTitle', 'heroSubtitle', 'heroImages', 'heroBackgrounds', 'aboutTeaser'],
  cancellation_policy: ['refundable', 'summary', 'refundableCases', 'notes'],
  payment_instructions: ['intro', 'options'],
  booking: ['allowPartialPayments', 'refundsHandledBy', 'pendingHoldsSeats', 'onlinePayments'],
  // Shown in the footer and on the Privacy Policy and Terms of Booking pages.
  legal: ['businessName', 'registrationNo', 'dotAccreditationNo', 'privacyEmail', 'privacyPolicy', 'terms', 'retentionYears'],
};

/** Long texts (Privacy Policy, Terms) and the short business details. */
const LEGAL_LIMITS = { businessName: 200, registrationNo: 100, dotAccreditationNo: 100, privacyEmail: 191, privacyPolicy: 20000, terms: 20000 };

/** Checks the legal fields and stamps the date a policy text last changed (shown as "Last updated"). */
function checkLegal(value, current) {
  for (const [k, max] of Object.entries(LEGAL_LIMITS)) {
    if (value[k] === undefined) continue;
    if (value[k] !== null && typeof value[k] !== 'string') throw ApiError.unprocessable('Enter text', [{ field: k, message: 'Enter text' }]);
    if ((value[k] ?? '').length > max) throw ApiError.unprocessable(`Must be ${max} characters or fewer`, [{ field: k, message: `Must be ${max.toLocaleString('en-US')} characters or fewer` }]);
  }
  if (value.privacyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.privacyEmail)) throw ApiError.unprocessable('Enter a valid email', [{ field: 'privacyEmail', message: 'Enter a valid email' }]);
  if (value.retentionYears !== undefined) {
    const y = Number(value.retentionYears);
    if (!Number.isInteger(y) || y < 1 || y > 20) throw ApiError.unprocessable('Choose between 1 and 20 years', [{ field: 'retentionYears', message: 'Choose between 1 and 20 years' }]);
    value = { ...value, retentionYears: y };
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const extra = {};
  if (value.privacyPolicy !== undefined && value.privacyPolicy !== (current.privacyPolicy ?? '')) extra.privacyUpdatedOn = stamp;
  if (value.terms !== undefined && value.terms !== (current.terms ?? '')) extra.termsUpdatedOn = stamp;
  return { ...value, ...extra };
}

async function getAll() {
  const rows = await prisma.websiteSetting.findMany({ where: { key: { in: Object.keys(EDITABLE) } }, include: { updatedBy: { select: { id: true, firstName: true, lastName: true } } } });
  return Object.fromEntries(
    Object.keys(EDITABLE).map((k) => {
      const row = rows.find((r) => r.key === k);
      return [k, { value: row?.value ?? {}, updatedAt: row?.updatedAt ?? null, updatedBy: row?.updatedBy ? `${row.updatedBy.firstName} ${row.updatedBy.lastName}` : null }];
    })
  );
}

/** Methods that can show a QR code to scan (GCash, Maya, QR Ph for banks). */
const QR_METHODS = ['GCASH', 'MAYA', 'BANK_TRANSFER', 'OTHER'];
/** An uploaded image: https (Cloudinary) or this site's own /api/uploads/. */
const isUploadedImage = (u) => typeof u === 'string' && u.length <= 500 && (/^https:\/\/\S+$/.test(u) || /^\/api\/uploads\/\S+$/.test(u));

/**
 * A payment link is shown as a button to customers, so only a real Wise link is accepted.
 * A QR code must be an image uploaded here, on a method that can be paid by scanning.
 */
function checkPaymentOptions(options) {
  if (!Array.isArray(options)) throw ApiError.unprocessable('Payment options must be a list');
  options.forEach((o, i) => {
    if (o?.qrUrl != null && o.qrUrl !== '') {
      if (!QR_METHODS.includes(o.method)) throw ApiError.unprocessable('This payment option cannot have a QR code', [{ field: `options[${i}].qrUrl`, message: 'Only GCash, Maya, bank transfer or other options can have a QR code' }]);
      if (!isUploadedImage(o.qrUrl)) throw ApiError.unprocessable('Upload the QR code again', [{ field: `options[${i}].qrUrl`, message: 'Upload the QR code again' }]);
    }
    if (o?.logoUrl != null && o.logoUrl !== '' && !isUploadedImage(o.logoUrl)) {
      throw ApiError.unprocessable('Upload the logo again', [{ field: `options[${i}].logoUrl`, message: 'Upload the logo again' }]);
    }
    if (o?.paymentLink == null || o.paymentLink === '') return;
    if (o.method !== 'WISE') throw ApiError.unprocessable('Only the Wise option can have a payment link', [{ field: `options[${i}].paymentLink`, message: 'Only the Wise option can have a payment link' }]);
    if (!isWiseLink(o.paymentLink)) throw ApiError.unprocessable('Enter your Wise payment link', [{ field: `options[${i}].paymentLink`, message: 'Use the link Wise gives you, starting with https://wise.com/pay/' }]);
  });
}

const CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY', 'KRW', 'CNY', 'HKD', 'AED', 'CHF', 'NZD'];

/** Display-only prices in other currencies: [{ code: 'USD', rate: 58.5 }] means 1 USD = ₱58.50. */
function checkExchangeRates(rates) {
  if (!Array.isArray(rates) || rates.length > 5) throw ApiError.unprocessable('Add up to 5 currencies', [{ field: 'exchangeRates', message: 'Up to 5 currencies' }]);
  const seen = new Set();
  rates.forEach((r, i) => {
    if (!CURRENCY_CODES.includes(r?.code) || seen.has(r.code)) throw ApiError.unprocessable('Choose a currency', [{ field: `exchangeRates[${i}].code`, message: 'Choose a different currency' }]);
    seen.add(r.code);
    if (!(Number(r.rate) > 0 && Number(r.rate) < 100000)) throw ApiError.unprocessable('Enter how many pesos one unit is worth', [{ field: `exchangeRates[${i}].rate`, message: 'Enter a rate above 0' }]);
  });
}

/** Home page background slideshow: up to 8 uploaded photo links (https, or this site's own /api/uploads/). */
const MAX_HERO_BACKGROUNDS = 8;
function checkHeroBackgrounds(list) {
  if (!Array.isArray(list) || list.length > MAX_HERO_BACKGROUNDS) throw ApiError.unprocessable(`Add up to ${MAX_HERO_BACKGROUNDS} photos`, [{ field: 'heroBackgrounds', message: `Up to ${MAX_HERO_BACKGROUNDS} photos` }]);
  list.forEach((u, i) => {
    if (typeof u !== 'string' || u.length > 500 || !(/^https:\/\/\S+$/.test(u) || /^\/api\/uploads\/\S+$/.test(u))) {
      throw ApiError.unprocessable('Invalid photo link', [{ field: `heroBackgrounds[${i}]`, message: 'Upload the photo again' }]);
    }
  });
}

/** Social links are shown as buttons on the website and in emails, so only full https:// links are accepted. */
const SOCIAL_LINKS = ['facebook', 'instagram', 'tiktok', 'youtube', 'messenger'];
function checkSocialLinks(value) {
  for (const k of SOCIAL_LINKS) {
    const v = value[k];
    if (v == null || v === '') continue;
    if (typeof v !== 'string' || v.length > 500 || !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(v.trim())) {
      throw ApiError.unprocessable('Use a full link starting with https://', [{ field: k, message: 'Use a full link starting with https://' }]);
    }
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SOCIAL_LINKS.includes(k) && typeof v === 'string' ? v.trim() : v]));
}

/** Merge-update one key. Unknown fields are rejected so typos don't silently vanish. */
async function update(key, value, req) {
  const allowed = EDITABLE[key];
  if (!allowed) throw ApiError.notFound('Unknown setting');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw ApiError.unprocessable('Setting value must be an object');
  const unknown = Object.keys(value).filter((k) => !allowed.includes(k));
  if (unknown.length) throw ApiError.unprocessable(`Unknown field(s): ${unknown.join(', ')}`);
  if (key === 'booking' && value.onlinePayments === true) throw ApiError.unprocessable('Online payments are not supported on this website');
  if (key === 'payment_instructions' && value.options !== undefined) checkPaymentOptions(value.options);
  if (key === 'social') value = checkSocialLinks(value);
  if (key === 'homepage' && value.heroBackgrounds !== undefined) checkHeroBackgrounds(value.heroBackgrounds);
  if (key === 'company' && value.exchangeRates !== undefined) {
    checkExchangeRates(value.exchangeRates);
    value = { ...value, exchangeRates: value.exchangeRates.map((r) => ({ code: r.code, rate: Number(r.rate) })) };
  }
  const current = await prisma.websiteSetting.findUnique({ where: { key } });
  if (key === 'legal') value = checkLegal(value, current?.value ?? {});
  if (JSON.stringify(value).length > 50_000) throw ApiError.unprocessable('Setting is too large');

  const merged = { ...(current?.value ?? {}), ...value };
  await prisma.websiteSetting.upsert({ where: { key }, update: { value: merged, updatedById: req.user.id }, create: { key, value: merged, updatedById: req.user.id } });
  await activity.log(req, 'SETTINGS_UPDATED', 'WebsiteSetting', null, { key, fields: Object.keys(value) });
  return merged;
}

/** Generic admin image upload (logo, hero banners, About photo). Returns { url, publicId }. */
async function uploadAsset(file, req) {
  const img = await upload.uploadImage(file, 'site');
  await activity.log(req, 'SITE_IMAGE_UPLOADED', 'WebsiteSetting', null, { publicId: img.publicId });
  return img;
}

module.exports = { getAll, update, uploadAsset, EDITABLE, CURRENCY_CODES };
