# ZenCity Security Policy & Threat Model

**Document Version:** 1.0.0  
**Last Updated:** October 2026  
**Applicability:** ZenCity Smart City Complaint & Analytics Platform

---

## 1. Security Model Overview

ZenCity enforces **defense-in-depth** across all architectural tiers:

```
[ Citizen / Officer / Admin Client ]
               │
               ▼ (HTTPS / TLS 1.3 Termination)
          [ Nginx ]
               │
               ▼ (Private Docker Virtual Network)
      [ Node.js Express API ]
      ├─ Helmet Security Headers (HSTS, CSP, X-Frame-Options)
      ├─ Trust Proxy Configuration (Rate limiting per client IP)
      ├─ Cryptographic JWT Verification (HMAC-SHA256, 24-hour default, set with JWT_EXPIRES_IN)
      ├─ Live Database Role & Active Account Verification
      ├─ Magic-Byte File Signature Inspection
      └─ Parameterized SQL Queries ($1, $2, ...)
         │                         │
         ▼                         ▼
   [ PostgreSQL ]        [ Python FastAPI Analytics ]
   - Strict FKs & CHECKs - Timing-Safe Service Auth (secrets.compare_digest)
   - Isolated DB Network - Internal Port Not Published
```

### Authentication & Role-Based Access Control (RBAC)
1. **Cryptographic Tokens:** Sessions use signed JSON Web Tokens (JWT) containing `userId`, `role`, `departmentId`, and millisecond-precision `authTime`.
2. **Authoritative Role Synchronization:** On every request, `authenticateToken` middleware queries the live PostgreSQL account record. If a user is deactivated or demoted by an administrator, the change takes effect immediately on the very next HTTP request without waiting for token expiration.
3. **Session Revocation:** Logout explicitly hashes and registers the active token into the `revoked_tokens` database table. Password reset records a revocation timestamp, instantly invalidating all prior sessions across devices.
4. **IDOR & Boundary Checks:** Citizens can only access complaints they authored (`user_id === req.user.userId`). Officers are restricted to complaints assigned to them or their assigned department. Admins have municipal oversight.

---

## 2. Key Security Architecture Decisions

| Mechanism | Implementation | Rationale |
| :--- | :--- | :--- |
| **Magic-Byte Upload Inspection** | `backend/middleware/upload.js` | Inspects binary file header magic bytes (`FF D8 FF` for JPEG, `89 50 4E 47` for PNG, and the WebP RIFF header; GIF is not accepted). Rejects disguised polyglots, web shells, and SVG XSS payloads. |
| **Parameterized SQL Everywhere** | `backend/config/db.js` & Controllers | 100% of SQL statements utilize positional placeholders (`$1, $2, ...`). Zero string concatenation in query construction prevents SQL injection. |
| **Fail-Closed Secrets** | `validateProductionConfiguration()` | Backend immediately exits with fatal error in production if `JWT_SECRET` is missing, under 32 characters, or uses known default placeholders. |
| **Timing-Safe Service Auth** | `secrets.compare_digest` in FastAPI | Internal Node-to-Python analytics requests are authenticated with `X-Internal-Token` verified in constant time to prevent timing side-channel attacks. |
| **No Child Processes** | `analyticsController.refreshAnalytics` | The API never runs local commands; analytics refresh is an authenticated call to the internal analytics service, which returns 503 to the admin when unavailable. |
| **Network Isolation** | `docker-compose.yml` | The Python FastAPI service (8000) has no published port. PostgreSQL (5432) and the backend (5000) are published on `127.0.0.1` only, so they are not reachable from other machines; nginx is the only public entry point. |

---

## 3. Threat Model & Scope

### In-Scope
- Horizontal and vertical privilege escalation (Citizen ↔ Officer ↔ Admin).
- Insecure Direct Object References (IDOR) on citizen tickets and attachments.
- Authentication bypass, token tampering, and replay attacks.
- SQL Injection, Command Injection, and Stored Cross-Site Scripting (XSS).
- Arbitrary file uploads and path traversal attacks.
- Denial of Service via endpoint flooding (guarded by Express rate limiters).

### Out-of-Scope (Accepted Academic/Local Constraints)
- Physical access to the hosting Docker engine or host filesystem.
- Distributed volumetric DDoS (>10,000 req/sec) requiring upstream Cloudflare/Anycast mitigation.
- Third-party map tile server availability (OpenStreetMap CDN).

---

## 4. Secret Rotation Protocol

Follow these steps to rotate production secrets with zero data loss:

### 1. Rotating `JWT_SECRET`
1. Generate a high-entropy 64-character secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Update `JWT_SECRET` in `.env` / environment secrets.
3. Restart backend service containers.
   *(Note: Stored active sessions will expire safely, prompting users to re-authenticate with their credentials.)*

### 2. Rotating `INTERNAL_SERVICE_KEY`
1. Generate a new 32-character service key:
   ```bash
   node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
   ```
2. Update `INTERNAL_SERVICE_KEY` in both `backend/.env` and `data_visualization/.env`.
3. Restart `zencity-backend` and `zencity-analytics` containers simultaneously.

### 3. Rotating `POSTGRES_PASSWORD`
1. Connect to PostgreSQL using administrative connection:
   ```sql
   ALTER USER zencity_user WITH PASSWORD 'NewSecurePass_987#';
   ```
2. Update `DB_PASSWORD` in `backend/.env` and `data_visualization/.env`.
3. Restart dependent microservices.

---

## 5. Vulnerability Disclosure Policy

If you discover a security vulnerability in ZenCity, please report it responsibly:

- **Email:** `security@zencity.local` or contact municipal system administrators directly.
- **Response SLA:** We acknowledge vulnerability reports within **48 hours** and aim to deploy verified patches within **7 days**.
- **Public Disclosure:** Please allow sufficient time for remediation prior to public disclosure.
