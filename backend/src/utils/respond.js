/** Standard success envelope: { success, data, meta?, message? } */
function ok(res, data, { meta, message, status = 200 } = {}) {
  return res.status(status).json({
    success: true,
    ...(message && { message }),
    data: data === undefined ? null : data,
    ...(meta && { meta }),
  });
}

const created = (res, data, opts = {}) => ok(res, data, { ...opts, status: 201 });

module.exports = { ok, created };
