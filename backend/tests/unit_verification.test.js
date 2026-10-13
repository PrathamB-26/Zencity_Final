const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const { VALID_TRANSITIONS, calculateDueDate } = require('../controllers/complaintController');
const { signToken, verifyToken, getJwtSecret, INSECURE_DEFAULT_SECRET } = require('../config/jwt');
const upload = require('../middleware/upload');

describe('Phase 3: Deep Unit Testing & Business Logic Verification', () => {
  // ==========================================================================
  // 1. Complaint SLA Calculation & Boundary Testing
  // ==========================================================================
  describe('1. SLA Due Date Calculations & Boundary Analysis', () => {
    test('calculateDueDate correctly computes SLA hours for all defined tiers', () => {
      const base = new Date('2026-06-01T12:00:00.000Z');

      // CRITICAL: 24h (+1 day)
      const criticalDue = calculateDueDate('CRITICAL', base);
      assert.strictEqual(criticalDue.toISOString(), '2026-06-02T12:00:00.000Z');
      assert.strictEqual(criticalDue.getTime() - base.getTime(), 24 * 3600 * 1000);

      // HIGH: 48h (+2 days)
      const highDue = calculateDueDate('HIGH', base);
      assert.strictEqual(highDue.toISOString(), '2026-06-03T12:00:00.000Z');
      assert.strictEqual(highDue.getTime() - base.getTime(), 48 * 3600 * 1000);

      // MEDIUM: 96h (+4 days)
      const mediumDue = calculateDueDate('MEDIUM', base);
      assert.strictEqual(mediumDue.toISOString(), '2026-06-05T12:00:00.000Z');
      assert.strictEqual(mediumDue.getTime() - base.getTime(), 96 * 3600 * 1000);

      // LOW: 168h (+7 days)
      const lowDue = calculateDueDate('LOW', base);
      assert.strictEqual(lowDue.toISOString(), '2026-06-08T12:00:00.000Z');
      assert.strictEqual(lowDue.getTime() - base.getTime(), 168 * 3600 * 1000);
    });

    test('calculateDueDate falls back safely to 96h (MEDIUM) for unknown or null priority', () => {
      const base = new Date('2026-06-01T12:00:00.000Z');
      const expectedMediumTime = base.getTime() + 96 * 3600 * 1000;

      assert.strictEqual(calculateDueDate(null, base).getTime(), expectedMediumTime);
      assert.strictEqual(calculateDueDate(undefined, base).getTime(), expectedMediumTime);
      assert.strictEqual(calculateDueDate('NON_EXISTENT', base).getTime(), expectedMediumTime);
      assert.strictEqual(calculateDueDate('', base).getTime(), expectedMediumTime);
    });

    test('calculateDueDate handles month rollover and leap year boundaries', () => {
      // Leap year rollover: Feb 28, 2028 + 48h (HIGH) -> March 1, 2028 (since 2028 is leap year, Feb has 29 days)
      const leapFeb28 = new Date('2028-02-28T00:00:00.000Z');
      const highLeapDue = calculateDueDate('HIGH', leapFeb28);
      assert.strictEqual(highLeapDue.toISOString(), '2028-03-01T00:00:00.000Z');

      // Year boundary rollover: Dec 30, 2026 + 96h -> Jan 3, 2027
      const yearEnd = new Date('2026-12-30T00:00:00.000Z');
      const yearEndDue = calculateDueDate('MEDIUM', yearEnd);
      assert.strictEqual(yearEndDue.toISOString(), '2027-01-03T00:00:00.000Z');
    });

    test('calculateDueDate behavior with lowercase priority inputs', () => {
      // Lowercase inputs are not normalized inside calculateDueDate directly, falling back to 96h
      const base = new Date('2026-06-01T12:00:00.000Z');
      const lowerCritical = calculateDueDate('critical', base);
      assert.strictEqual(lowerCritical.toISOString(), '2026-06-05T12:00:00.000Z', 'Lowercase critical defaults to 96h if not pre-normalized');
    });
  });

  // ==========================================================================
  // 2. Complaint State Machine Transitions Matrix
  // ==========================================================================
  describe('2. State Machine Transition Rules & Invariants', () => {
    test('State machine defines exhaustive and valid forward paths', () => {
      const allStates = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'];

      for (const st of allStates) {
        assert.ok(Array.isArray(VALID_TRANSITIONS[st]), `State ${st} must map to an array of transitions`);
      }

      // SUBMITTED can transition to ASSIGNED, REJECTED, or WITHDRAWN
      assert.deepStrictEqual(VALID_TRANSITIONS.SUBMITTED, ['ASSIGNED', 'REJECTED', 'WITHDRAWN']);

      // ASSIGNED can transition to IN_PROGRESS, REJECTED, or WITHDRAWN
      assert.deepStrictEqual(VALID_TRANSITIONS.ASSIGNED, ['IN_PROGRESS', 'REJECTED', 'WITHDRAWN']);

      // IN_PROGRESS can only transition to RESOLVED
      assert.deepStrictEqual(VALID_TRANSITIONS.IN_PROGRESS, ['RESOLVED']);

      // RESOLVED can only transition to CLOSED
      assert.deepStrictEqual(VALID_TRANSITIONS.RESOLVED, ['CLOSED']);

      // Terminal states must have empty outgoing transition arrays
      assert.deepStrictEqual(VALID_TRANSITIONS.CLOSED, [], 'CLOSED must be terminal');
      assert.deepStrictEqual(VALID_TRANSITIONS.REJECTED, [], 'REJECTED must be terminal');
      assert.deepStrictEqual(VALID_TRANSITIONS.WITHDRAWN, [], 'WITHDRAWN must be terminal');
    });

    test('Disallowed transitions are rejected by the transition matrix', () => {
      assert.ok(!VALID_TRANSITIONS.SUBMITTED.includes('RESOLVED'), 'Cannot skip to RESOLVED from SUBMITTED');
      assert.ok(!VALID_TRANSITIONS.SUBMITTED.includes('CLOSED'), 'Cannot skip to CLOSED from SUBMITTED');
      assert.ok(!VALID_TRANSITIONS.IN_PROGRESS.includes('CLOSED'), 'Cannot jump directly from IN_PROGRESS to CLOSED');
      assert.ok(!VALID_TRANSITIONS.RESOLVED.includes('IN_PROGRESS'), 'Cannot regress from RESOLVED to IN_PROGRESS');
      assert.ok(!VALID_TRANSITIONS.CLOSED.includes('SUBMITTED'), 'Cannot resurrect a CLOSED complaint');
      assert.ok(!VALID_TRANSITIONS.REJECTED.includes('IN_PROGRESS'), 'Cannot revive a REJECTED complaint');
    });
  });

  // ==========================================================================
  // 3. JWT and Authentication Token Utilities
  // ==========================================================================
  describe('3. Authentication Tokens & Cryptographic Verification', () => {
    test('signToken generates verifyable JWT with configured payload', () => {
      const payload = { userId: 42, role: 'CITIZEN', email: 'citizen42@zencity.test' };
      const token = signToken(payload);
      assert.ok(typeof token === 'string' && token.split('.').length === 3);

      const decoded = verifyToken(token);
      assert.strictEqual(decoded.userId, 42);
      assert.strictEqual(decoded.role, 'CITIZEN');
      assert.strictEqual(decoded.email, 'citizen42@zencity.test');
      assert.ok(decoded.exp > decoded.iat);
    });

    test('verifyToken throws on expired, tampered, or invalid tokens when called synchronously', () => {
      // Invalid signature
      assert.throws(() => verifyToken('invalid.token.signature'), /invalid token/i);
      assert.throws(() => verifyToken(''), /jwt must be provided/i);
      assert.throws(() => verifyToken(null), /jwt must be provided/i);
      assert.throws(() => verifyToken(undefined), /jwt must be provided/i);

      // Tampered payload
      const token = signToken({ userId: 1, role: 'CITIZEN' });
      const parts = token.split('.');
      const tampered = `${parts[0]}.${Buffer.from('{"userId":1,"role":"ADMIN"}').toString('base64url')}.${parts[2]}`;
      assert.throws(() => verifyToken(tampered), /invalid signature/i);
    });

    test('verifyToken invokes callback with error on invalid tokens when callback provided', (t, done) => {
      verifyToken('tampered.token.here', (err, decoded) => {
        assert.ok(err instanceof Error);
        assert.strictEqual(decoded, undefined);
        done();
      });
    });

    test('Password reset tokens must require password_reset purpose check', () => {
      const resetToken = jwt.sign(
        { email: 'user@test.local', purpose: 'password_reset' },
        getJwtSecret(),
        { expiresIn: '15m' }
      );
      const decodedReset = jwt.verify(resetToken, getJwtSecret());
      assert.strictEqual(decodedReset.purpose, 'password_reset');

      const regularToken = signToken({ userId: 5, email: 'user@test.local' });
      const decodedRegular = jwt.verify(regularToken, getJwtSecret());
      assert.strictEqual(decodedRegular.purpose, undefined, 'Regular auth session token must not contain password_reset purpose');
    });
  });

  // ==========================================================================
  // 4. File Upload Mime-Type & Extension Security Filtering
  // ==========================================================================
  describe('4. File Upload MIME and Extension Whitelist Filter', () => {
    test('Multer filter accepts valid image formats', () => {
      const validFiles = [
        { originalname: 'pothole.jpg', mimetype: 'image/jpeg' },
        { originalname: 'street.jpeg', mimetype: 'image/jpeg' },
        { originalname: 'dump.png', mimetype: 'image/png' },
        { originalname: 'leak.webp', mimetype: 'image/webp' },
        { originalname: 'UPPERCASE.JPG', mimetype: 'image/jpeg' },
      ];

      for (const file of validFiles) {
        let passed = null;
        let err = null;
        upload.fileFilter({}, file, (e, p) => {
          err = e;
          passed = p;
        });
        assert.strictEqual(err, null, `Should not error on ${file.originalname}`);
        assert.strictEqual(passed, true, `Should accept ${file.originalname}`);
      }
    });

    test('Multer filter strictly rejects dangerous and non-image extensions', () => {
      const dangerousFiles = [
        { originalname: 'malware.exe', mimetype: 'application/x-msdownload' },
        { originalname: 'script.sh', mimetype: 'text/x-shellscript' },
        { originalname: 'document.pdf', mimetype: 'application/pdf' },
        { originalname: 'payload.js', mimetype: 'application/javascript' },
        { originalname: 'exploit.svg', mimetype: 'image/svg+xml' }, // SVG contains script risks
        { originalname: 'photo.php.jpg', mimetype: 'application/x-php' }, // Double extension with non-image mime
      ];

      for (const file of dangerousFiles) {
        let passed = null;
        let err = null;
        upload.fileFilter({}, file, (e, p) => {
          err = e;
          passed = p;
        });
        assert.strictEqual(passed, false, `Should reject ${file.originalname}`);
        assert.ok(err instanceof Error, `Should return error for ${file.originalname}`);
      }
    });

    test('Multer enforces 5MB file size limit ceiling', () => {
      assert.strictEqual(upload.limits.fileSize, 5242880, 'File size limit must be exactly 5MB (5242880 bytes)');
    });
  });

  // ==========================================================================
  // 5. Password Policy & Hashing Integrity
  // ==========================================================================
  describe('5. Password Strength Validation & Bcrypt Cryptography', () => {
    test('Bcrypt genSalt and hash work with variable work factors', async () => {
      const password = 'CivicAction#2026';
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash(password, salt);

      assert.ok(hash.startsWith('$2a$10$') || hash.startsWith('$2b$10$'));
      assert.strictEqual(await bcrypt.compare(password, hash), true);
      assert.strictEqual(await bcrypt.compare('WrongPassword', hash), false);
    });
  });
});
