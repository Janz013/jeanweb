const cloudinary = require('cloudinary').v2;
const env = require('./env');

if (env.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  if (env.isProduction) console.log(`[cloudinary] Ready: photos upload to Cloudinary (cloud "${env.CLOUDINARY_CLOUD_NAME}").`);
} else if (env.isProduction) {
  // Names only, never values: tells you exactly which variable to add on the host.
  const missing = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].filter((k) => !process.env[k]);
  console.error(`[cloudinary] NOT configured: photo uploads will fail (503). Missing: ${missing.join(', ')}. Add them to this service's variables and redeploy.`);
} else if (env.NODE_ENV !== 'test') {
  console.warn(`[cloudinary] Not configured: uploaded images are saved on this computer in ${env.UPLOAD_DIR} (development only).`);
}

module.exports = cloudinary;
