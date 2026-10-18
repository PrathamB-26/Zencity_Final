const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

// Uploads land in a private temp directory; services/storage.js moves a validated photo
// to its final home (local directory or S3) only once the request succeeds.
const tempDir = path.join(os.tmpdir(), 'zencity-uploads');
fs.mkdirSync(tempDir, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIMETYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function isValidImageBuffer(buffer) {
  if (!buffer || buffer.length < 12) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return true;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4E &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0D &&
    buffer[5] === 0x0A &&
    buffer[6] === 0x1A &&
    buffer[7] === 0x0A
  ) {
    return true;
  }

  // WEBP: RIFF .... WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return true;
  }

  return false;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempDir);
  },
  // The file name becomes the storage key, so it is random and never derived from user input
  // beyond the (already allow-listed) extension.
  filename: (req, file, cb) => {
    const ext = path.extname(path.basename(file.originalname || '')).toLowerCase();
    cb(null, `complaint-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const sanitizedBase = path.basename(file.originalname || '');
  const ext = path.extname(sanitizedBase).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  // Reject executable or dangerous extensions immediately
  const BLOCKED_EXTENSIONS = new Set(['.exe', '.sh', '.bat', '.cmd', '.php', '.phtml', '.js', '.py', '.svg', '.html', '.htm']);
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return cb(new Error('Only image files (JPEG, JPG, PNG, WEBP) are allowed.'), false);
  }

  if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIMETYPES.has(mime)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files (JPEG, JPG, PNG, WEBP) are allowed.'), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter,
});

const validateUploadedImage = (req, res, next) => {
  if (!req.file) {
    return next();
  }

  const filePath = req.file.path;
  try {
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    if (bytesRead < 12 || !isValidImageBuffer(buffer)) {
      try {
        fs.unlinkSync(filePath);
      } catch (_) {
        // Ignore unlink failure
      }
      delete req.file;
      return res.status(400).json({
        success: false,
        message: 'Invalid file content: uploaded file does not contain a valid image header (JPEG, PNG, WEBP).',
      });
    }

    next();
  } catch (err) {
    try {
      fs.unlinkSync(filePath);
    } catch (_) {
      // Ignore unlink failure
    }
    delete req.file;
    return res.status(400).json({
      success: false,
      message: 'Failed to verify uploaded image content.',
    });
  }
};

// Removes a file multer already stored when the request is rejected afterwards.
function discardUpload(req) {
  if (req && req.file && req.file.path) {
    fs.unlink(req.file.path, () => {});
  }
}

upload.validateUploadedImage = validateUploadedImage;
upload.discardUpload = discardUpload;
upload.isValidImageBuffer = isValidImageBuffer;

module.exports = upload;
