# Security Policy

## Threat model — 16 November 2026

The [STRIDE analysis integrated into the roadmap](docs/roadmap.md#analyse-stride)
contains the threat model, source evidence, risk scores and dated validation for
revision `8c6ccc3`. Its 22 open scenarios (6 P0, 12 P1, 4 P2) map to the tasks in
that same roadmap. Documenting these findings does not remediate them.

The existing measures and checklist below describe individual controls, not
complete coverage of every route. In particular, service-role API calls bypass
RLS, and protected pages do not authorize their API handlers. The threat model
records the limits of validation, error handling, logging and session revocation.
No production configuration or deployed exploitability was verified.

Validation results, limits and acceptance criteria are maintained in the
[canonical roadmap](docs/roadmap.md#analyse-stride).

## Security Measures Implemented

### 1. Input Validation & Sanitization
- Email validation with regex patterns
- String sanitization to prevent XSS attacks
- Input length limits and type checking
- Tutor ID validation against whitelist

### 2. Security Headers

The versioned `next.config.js` configures the following response headers:

| Header | Value |
| --- | --- |
| X-DNS-Prefetch-Control | on |
| X-Frame-Options | SAMEORIGIN |
| X-Content-Type-Options | nosniff |
| X-XSS-Protection | 1; mode=block (legacy browser header) |
| Referrer-Policy | origin-when-cross-origin |
| Strict-Transport-Security | max-age=31536000 |
| Content-Security-Policy-Report-Only | built from the sources used by the app (see below) |

`poweredByHeader` is disabled. No claim is made about additional hosting
headers without a deployment check.

The CSP is **report-only** (`Content-Security-Policy-Report-Only`): the browser
reports violations in its console and blocks nothing. It lists the sources the
application uses:

- Next.js: `'self'` scripts and styles, inline scripts/styles required by Next
  and styled-jsx (`'unsafe-inline'`), self-hosted `next/font` files
  (`font-src 'self' data:`). `'unsafe-eval'` is added only in development.
- Supabase: `https://*.supabase.co`, `wss://*.supabase.co`, plus the origin and
  websocket origin derived from `NEXT_PUBLIC_SUPABASE_URL` (local
  `127.0.0.1:54321` included).
- Stripe hosted Checkout: `https://js.stripe.com`, `https://checkout.stripe.com`
  and `https://hooks.stripe.com` frames, `https://api.stripe.com` and
  `https://r.stripe.com` connections, `form-action` to checkout.
- LiveKit: websocket origin derived from `NEXT_PUBLIC_LIVEKIT_SERVER_URL`
  (local `ws://127.0.0.1:7880`, hosted `wss://`).
- Mercure: origin derived from `NEXT_PUBLIC_MERCURE_URL` for Server-Sent Events.
- Images: `'self'`, `data:`, `blob:`, `https://*.supabase.co`,
  `https://images.pexels.com`, `https://i.pravatar.cc`, `https://cdn.sanity.io`.
- Media, workers and frames: `media-src 'self' blob:`, `worker-src 'self' blob:`,
  `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`.

Local browser verification on 2 January 2027 covered sign-in, the student
payment page, the hosted Stripe checkout redirect (landing page mocked) and
the LiveKit page; the local LiveKit server logged the participant as connected,
and no CSP violation was reported. The headless page still showed its generic
media-device connection error. The main remaining step before enforcement is a production check with
the real LiveKit, Mercure and Stripe endpoints, then replacing
`Content-Security-Policy-Report-Only` with `Content-Security-Policy`. Next
inline scripts also need a nonce strategy if `'unsafe-inline'` is to be removed.

HSTS is set to one year without `includeSubDomains` or `preload`: subdomains
are not verified, and the header only takes effect over HTTPS. A deployment
check of the canonical HTTPS domain is still required.

### Session revocation — 1 January 2027

- `profiles.session_version` is written into the Auth.js JWT at sign-in and
  compared with the profile on every `getUserSession` call (same single profile
  read). A missing or stale generation is refused.
- The service-only RPC `revoke_user_sessions(user_id)` increments the generation
  and deletes the user's `auth.sessions` rows (refresh tokens cascade). It runs
  before password changes and resets, on ban/reactivation and on admin role
  change. `POST /api/auth/logout` accepts `{ "all": true }` for a global logout;
  simple logout only clears the cookie.
- Supabase access tokens stay short (`jwt_expiry = 900` in local config; set the
  same value in hosted Auth settings). LiveKit tokens are capped at 15 minutes.
- Migration `20270101120000_session_version_revocation.sql` was applied to
  production on 1 January 2027 after backups. The production check verified
  that the migration executor (postgres) owns the function and can delete in
  `auth.sessions`; cookies were refused and Supabase sessions deleted after
  password reset, ban, role change and global logout. Existing Auth.js cookies
  without a generation must sign in again. Hosted `jwt_expiry` still needs to be
  set to 900 seconds; the current CLI account cannot read or write hosted Auth
  config (403), so use the Dashboard or a Management API token with
  `auth_config_write`.

Authorization and payments — 14 November 2026

- Administrator and tutor access require the persisted `ADMIN` or `TUTOR`
  profile role. E-mail addresses and notification recipients never grant
  permissions; the former admin e-mail tutor exceptions in the assignment,
  sync and delete routes are removed. The `ADMIN` role already grants tutor
  capability. Migration `20270102130000_explicit_tutor_roles.sql` confirms the
  two listed accounts as explicit `ADMIN`; it is applied to production before
  this release.
- API session helpers recheck the active profile and its current role; a
  disabled account or a revoked administrator role cannot rely on an old JWT.
- The Stripe signature is checked on the original request body. Settlement
  triggers one database transaction for payment, ledger and balance. Event
  and payment-source uniqueness prevent concurrent/repeated crediting.
- Apply `20261114154431_stripe_atomic_credits.sql` before the webhook change.
  It grants RPC execution only to `service_role`, uses security invoker, and
  aborts on duplicate legacy invoice references. Already-paid legacy entries
  without a reliable ledger reference require reconciliation before replay.
- DB errors return HTTP 500 to Stripe for retry. Logs contain event ID/type,
  without customer payloads. Refund credit reversal remains subject to the
  commercial rules in SK-001; it is not implemented by this transaction.

Dependency audit on 14 November 2026: Next.js 16.4.6 and Zod 4.6.6 replace
the vulnerable versions. After compatible fixes, `npm audit` reports no
critical vulnerabilities; three high alerts (Nodemailer and its Auth.js
dependency chain) and seven moderate development-tool alerts remain. Their major updates require separate
compatibility checks; `npm audit fix --force` was not used.

### 3. TypeScript Configuration
- Strict mode enabled
- Strict null checks
- Force consistent casing in file names
- No implicit any types

### 4. Error Handling
- Global ErrorBoundary component
- Secure logging with sensitive data redaction
- Proper error messages without information leakage

### 5. Storage Security
- Safe localStorage operations with error handling
- Server-side rendering compatibility
- Input validation before storage

### 6. Dependencies
- Regular security audits with `npm audit`
- ESLint security plugin
- Up-to-date dependencies

## Reporting Security Vulnerabilities

If you discover a security vulnerability, please report it to:
- Email: security@sikaschool.com
- Please include:
  - Description of the vulnerability
  - Steps to reproduce
  - Potential impact
  - Suggested fix (if any)

## Security Best Practices

### For Developers
1. Always validate and sanitize user inputs
2. Use TypeScript strict mode
3. Run security audits regularly
4. Keep dependencies updated
5. Follow the principle of least privilege
6. Log security events appropriately

### For Deployment
1. Use HTTPS in production
2. Set secure environment variables
3. Enable security headers
4. Monitor for security issues
5. Regular security updates

## Security Checklist

- [x] Input validation implemented
- [x] Security headers configured
- [x] Error handling in place
- [x] TypeScript strict mode enabled
- [x] ESLint security rules configured
- [x] Secure logging implemented
- [x] ErrorBoundary component added
- [x] Accessibility features implemented
- [x] Image optimization configured
- [x] Environment variables validation

## Regular Security Tasks

1. **Weekly**: Run `npm audit` and fix vulnerabilities
2. **Monthly**: Update dependencies
3. **Quarterly**: Security code review
4. **Annually**: Penetration testing (when applicable)
