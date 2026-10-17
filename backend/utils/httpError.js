// An error that carries the HTTP status to answer with. Services throw these; the
// central error handler in server.js turns them into { success: false, message }.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

const badRequest = (message) => new HttpError(400, message);
const forbidden = (message) => new HttpError(403, message);
const notFound = (message) => new HttpError(404, message);
const conflict = (message) => new HttpError(409, message);
const unprocessable = (message) => new HttpError(422, message);

module.exports = { HttpError, badRequest, forbidden, notFound, conflict, unprocessable };
