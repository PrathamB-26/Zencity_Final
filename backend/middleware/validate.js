const { discardUpload } = require('./upload');

// Validates req.params / req.query / req.body against zod schemas and stores the parsed
// values on req.valid. The first problem is returned in the usual response shape: 400 for a
// malformed path parameter, 422 for invalid query/body fields. An already-stored upload
// is deleted when validation fails.
module.exports = function validate(schemas) {
  return (req, res, next) => {
    req.valid = req.valid || {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] || {});
      if (!result.success) {
        discardUpload(req);
        const issue = result.error.issues[0];
        return res.status(part === 'params' ? 400 : 422).json({ success: false, message: issue.message });
      }
      req.valid[part] = result.data;
    }
    next();
  };
};
