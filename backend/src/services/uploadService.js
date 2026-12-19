const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const cloudinary = require('../config/cloudinary');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

/** URL prefix for images kept on this computer (development without Cloudinary). */
const LOCAL_URL = '/api/uploads';
const LOCAL_ID = /^local\/([a-z-]{1,30})\/([a-f0-9]{32}\.(?:jpg|png|webp))$/;

function extensionOf(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return 'png';
  return 'webp';
}

/** Development only: save to backend/uploads/<folder>/<random>.<ext>. Names are random, never the user's. */
async function saveLocally(file, subfolder) {
  if (!/^[a-z-]{1,30}$/.test(subfolder)) throw new Error(`Bad upload folder: ${subfolder}`);
  const name = `${crypto.randomBytes(16).toString('hex')}.${extensionOf(file.buffer)}`;
  await fs.mkdir(path.join(env.UPLOAD_DIR, subfolder), { recursive: true });
  await fs.writeFile(path.join(env.UPLOAD_DIR, subfolder, name), file.buffer, { flag: 'wx' });
  return { url: `${LOCAL_URL}/${subfolder}/${name}`, publicId: `local/${subfolder}/${name}` };
}

/** Stream an in-memory image to Cloudinary (or, in development without keys, save it locally). Returns { url, publicId }. */
function uploadImage(file, subfolder) {
  if (env.localUploads) {
    return saveLocally(file, subfolder).catch((err) => {
      console.error('[uploads] local save failed:', err.message);
      throw new ApiError(500, 'Could not save the image. Please try again.');
    });
  }
  if (!env.cloudinaryConfigured) {
    return Promise.reject(new ApiError(503, 'Image uploads are not configured yet (Cloudinary keys missing)'));
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${env.CLOUDINARY_FOLDER}/${subfolder}`,
        resource_type: 'image',
        // Keep originals reasonable and strip metadata (GPS etc.).
        transformation: [{ width: 2400, height: 2400, crop: 'limit', quality: 'auto' }],
      },
      (err, result) => {
        if (err) return reject(new ApiError(502, 'Image upload failed. Please try again.'));
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(file.buffer);
  });
}

/** Best-effort delete; a failure only leaves an orphan file in Cloudinary. */
async function deleteImage(publicId) {
  const local = publicId && LOCAL_ID.exec(publicId);
  if (local) {
    await fs.unlink(path.join(env.UPLOAD_DIR, local[1], local[2])).catch(() => {});
    return;
  }
  if (!publicId || !env.cloudinaryConfigured) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error('[cloudinary] delete failed:', publicId, err.message);
  }
}

module.exports = { uploadImage, deleteImage, LOCAL_URL };
