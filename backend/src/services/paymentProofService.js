/**
 * Customers' screenshots of their payments ("I've paid"). They can show account names and numbers, so
 * they are never at a public address:
 *  - on Cloudinary they are uploaded as "authenticated" (private) images; the server fetches them with a
 *    signed address and passes them on only to signed-in staff;
 *  - in development without Cloudinary they are saved in backend/private-uploads, which is not served.
 * A screenshot is deleted once the payment is recorded or the claim dismissed, and with its reservation.
 *
 * Stored keys: "cld:<public id>.<format>" (Cloudinary) or "local:<random>.<ext>" (development).
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const cloudinary = require('../config/cloudinary');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const LOCAL_DIR = process.env.PRIVATE_UPLOAD_DIR || path.join(env.UPLOAD_DIR, '..', 'private-uploads');
const LOCAL_KEY = /^local:([a-f0-9]{32}\.(?:jpg|png|webp))$/;
const CLD_KEY = /^cld:(.+)\.(jpg|png|webp)$/;
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const extensionOf = (buf) => (buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf[0] === 0x89 && buf[1] === 0x50 ? 'png' : 'webp');

/** Saves the screenshot privately. Returns the key to store on the reservation. */
async function save(file) {
  if (env.localUploads) {
    const name = `${crypto.randomBytes(16).toString('hex')}.${extensionOf(file.buffer)}`;
    try {
      await fs.mkdir(LOCAL_DIR, { recursive: true });
      await fs.writeFile(path.join(LOCAL_DIR, name), file.buffer, { flag: 'wx' });
    } catch (err) {
      console.error('[payment proof] local save failed:', err.message);
      throw new ApiError(500, 'We could not save your screenshot. Please try again.');
    }
    return `local:${name}`;
  }
  if (!env.cloudinaryConfigured) throw new ApiError(503, 'Screenshots cannot be received right now. Please enter the payment reference instead.');
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${env.CLOUDINARY_FOLDER}/payment-proofs`,
        type: 'authenticated',
        resource_type: 'image',
        // Big enough to read every number; strips metadata (GPS etc.).
        transformation: [{ width: 2000, height: 2000, crop: 'limit', quality: 'auto' }],
      },
      (err, result) => {
        if (err) {
          console.error('[payment proof] upload failed:', err.message);
          return reject(new ApiError(502, 'We could not save your screenshot. Please try again.'));
        }
        const format = ['jpg', 'png', 'webp'].includes(result.format) ? result.format : 'jpg';
        resolve(`cld:${result.public_id}.${format}`);
      }
    );
    stream.end(file.buffer);
  });
}

/** The screenshot's bytes, for staff only (the route checks the session). */
async function read(key) {
  const local = key && LOCAL_KEY.exec(key);
  if (local) {
    const buffer = await fs.readFile(path.join(LOCAL_DIR, local[1])).catch(() => null);
    if (!buffer) throw ApiError.notFound('The screenshot is no longer available');
    return { buffer, contentType: TYPES[local[1].split('.').pop()], ext: local[1].split('.').pop() };
  }
  const cld = key && CLD_KEY.exec(key);
  if (!cld || !env.cloudinaryConfigured) throw ApiError.notFound('The screenshot is no longer available');
  const [, publicId, format] = cld;
  const url = cloudinary.url(publicId, { type: 'authenticated', resource_type: 'image', sign_url: true, secure: true, format });
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) throw ApiError.notFound('The screenshot is no longer available');
  return { buffer: Buffer.from(await res.arrayBuffer()), contentType: TYPES[format], ext: format };
}

/** Best-effort delete: a failure only leaves an unused private file behind. */
async function remove(key) {
  const local = key && LOCAL_KEY.exec(key);
  if (local) return fs.unlink(path.join(LOCAL_DIR, local[1])).catch(() => {});
  const cld = key && CLD_KEY.exec(key);
  if (!cld || !env.cloudinaryConfigured) return;
  try {
    await cloudinary.uploader.destroy(cld[1], { type: 'authenticated', resource_type: 'image', invalidate: true });
  } catch (err) {
    console.error('[payment proof] delete failed:', err.message);
  }
}

/** Deletes several, without waiting (used after the database change is saved). */
function removeAll(keys) {
  for (const k of new Set(keys.filter(Boolean))) remove(k);
}

module.exports = { save, read, remove, removeAll, LOCAL_DIR };
