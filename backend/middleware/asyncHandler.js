// Forwards rejected promises from async route handlers to the central error handler,
// so handlers do not need their own try/catch.
module.exports = function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
};
