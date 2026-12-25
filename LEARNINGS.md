# LEARNINGS.md

Living architectural log, library evaluations, and gotchas for the **Department Guest & Group Invitation System**.

---

## 2026-12-23 — Better Auth + MongoDB + RBAC + DaisyUI + On-Device ID Scanning

**Goal:** Upgrade authentication to Better Auth with httpOnly cookies and configurable RBAC, add on-device Fayda QR & Passport MRZ scanning (without name-tag generation), add department-targeted Door Entry Requests, Bot notifications, Visit History, security hardening, and a DaisyUI UI audited by Impeccable.

### Libraries evaluated

| Area | Candidate A | Candidate B | Verdict | Reason |
| --- | --- | --- | --- | --- |
| Auth & RBAC | `better-auth` (MongoDB adapter + `admin` access-control plugin) | Custom JWT + bcrypt + custom role middleware | `better-auth` | Built-in httpOnly cookie sessions, CSRF/origin checks, `createAccessControl`/`newRole`, and clean `toNodeHandler` Express 5 integration. |
| UI Kit | `tailwindcss` + `daisyui` | Plain custom CSS / MUI | `tailwindcss` + `daisyui` | Requested by user; semantic themes, accessible form/card/badge/modal primitives, rapid responsive layouts. |
| Icons | `lucide-react` | Raw emojis / Heroicons | `lucide-react` | Tree-shakeable, consistent 2px stroke SVG icons, zero emoji UI slop. |
| Dense QR (Fayda) | `@undecaf/zbar-wasm` | `jsqr` / `html5-qrcode` | `@undecaf/zbar-wasm` | Proven in Milo (`D:\Apps\DIY\Milo`) on dense Ethiopian Fayda QR codes where `jsqr` fails; runs in-browser via Vite `?url` WASM bundling. |
| Passport MRZ OCR | `tesseract.js` (self-hosted local worker/core) | Server-only OCR / manual entry | `tesseract.js` | Self-hosted `/tesseract/*` assets work offline and satisfy strict same-origin CSP (`wasm-unsafe-eval` + `blob:`). |
| Validation | `zod` | Manual `if` checks | `zod` | Single schema validation for env vars, API payloads, and structured errors. |

### Reference files studied

- `D:\Apps\DIY\Milo\packages\shared\src\fayda.ts` — Colon-delimited Fayda QR format (`<photo-base64url>:DLT:<full name>:V:<v>:G:<sex>:A:<FIN>:D:<YYYY/MM/DD>:SIGN:<jwt>`). Note: photo is `image/webp` base64url; **do not** generate printable Milo badges/name tags, only extract and show photo + identity details + premise entry status.
- `D:\Apps\DIY\Milo\packages\shared\src\mrz.ts` — ICAO 9303 TD3 (passport 2×44) & TD1 (ID 3×30) MRZ parser with weighted 7-3-1 check digits.
- `D:\Apps\DIY\Milo\apps\web\src\lib\qr\zbar.ts` — ZBar WASM camera + file decoder with Vite `?url` import.
- `D:\Apps\DIY\Milo\apps\api\src\utils\crypt.ts` — AES-256-GCM authenticated encryption at rest (`iv:authTag:ciphertext`).
- `D:\Apps\2018\TeleMoon\agent.md` — Engineering, design, error handling, testing, and git protocol (`AGENTS.md`).

### Edge cases & gotchas discovered

- **Express 5 wildcard routing:** Express 5 (`path-to-regexp` v8) rejects `/api/auth/*`; Better Auth must be mounted with `/api/auth/*splat` **before** `express.json()`.
- **Better Auth + MongoDB:** `mongodbAdapter(db)` requires a native `mongodb` `Db` instance (available from `mongoose.connection.getClient().db()` or `MongoClient`).
- **Username / Phone login with Better Auth:** Enabling the `username` plugin alongside `emailAndPassword` allows staff to sign in with their phone number (`+251...`) as `username` OR with their email, while keeping httpOnly cookie sessions.
- **Better Auth `createAccessControl`:** Custom roles do not inherit defaults automatically; keep default role keys or spread default statements when defining `admin`, `department_lead`, `gatekeeper`, and `security`, and bridge custom MongoDB roles cleanly in `requirePermission`.
- **Fayda photo XSS safety:** Always validate `photoDataUrl` against `^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$` (explicitly rejecting `image/svg+xml`) and enforce a size cap.
- **Public pass lookup privacy:** Unauthenticated `/api/invitations/lookup` should not leak phone numbers, FINs, or host contacts; mask or omit PII publicly while returning full verification cards (with photo) only to authenticated staff.

### Decision

- Keep Mongoose for domain collections (`Department`, `Invitation`, `GuestMember`, `AuditLog`, `Role`, `BotSettings`, `NotificationLog`) and use `mongodbAdapter` via the same MongoDB connection for Better Auth (`user`, `session`, `account`, `verification`).
- Use Vite + Tailwind CSS + DaisyUI + `lucide-react` + `vitest` + `@testing-library/react` in `frontend`.
- Keep all shared domain logic (RBAC permission catalog, Fayda parser, MRZ parser) cleanly mirrored/shared and covered by unit & integration tests.

---

## 2026-12-25 — Session Hydration (`/api/session`) & API Base URL Normalization

**Goal:** Eliminate unauthenticated `401` console noise on initial app load and prevent `404` errors on `/me` when `VITE_API_URL` omits `/api`.

### Edge cases & gotchas discovered

- Calling protected `GET /api/me` on mount in `App.jsx` logs `401 (Unauthorized)` in the browser console on every signed-out visit (twice in dev under React `StrictMode`).
- `frontend/src/services/api.js` expects `VITE_API_URL` to end with `/api`, while `frontend/src/lib/authClient.js` expects `VITE_BACKEND_URL` **without** `/api`. Setting `VITE_API_URL` to a bare origin turns `api.get('/me')` into a `404` on `/me`.
- `backend/src/middleware/auth.js` previously had a bare `catch {}` that swallowed unexpected session resolution errors as `401`.

### Decision

- Extract `resolveSession(req, getAuth)` in `backend/src/middleware/auth.js` and log unexpected failures before returning `{ status: 'error' }`.
- Add passive `GET /api/session` returning `200 { authenticated, user, permissions }` (for both Better Auth and Guard Kiosk cookies), matching the existing `GET /api/guards/kiosk/status` pattern, while keeping `GET /api/me` strictly `401` for protected callers.
- Switch `App.jsx` session hydration to `GET /api/session` with `AbortController` cleanup.
- Add `normalizeApiBaseUrl()` in `frontend/src/services/api.js` and document `VITE_API_URL` vs `VITE_BACKEND_URL` in `frontend/.env.example`.

### Follow-ups

- Migrate `backend/.env` from `JWT_SECRET` to `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` / `FRONTEND_ORIGIN` / `ENCRYPTION_KEY` before deploying with `NODE_ENV=production`.
- Switch `express-rate-limit` import in `backend/src/app.js` to the named `{ rateLimit }` export to remove the deprecation warning.
