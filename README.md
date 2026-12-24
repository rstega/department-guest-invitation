# Department Guest & Gate Access Portal

Role-based visitor access, gate verification, and department entry request platform built with **Express 5 + MongoDB + Better Auth** and **React 19 + Vite 8 + Tailwind CSS + DaisyUI**.

## Features

- **Better Auth & Configurable RBAC:** httpOnly cookie sessions (`better-auth` MongoDB adapter + `username` & `admin` plugins), built-in roles (`admin`, `department_lead`, `gatekeeper`, `security`), and an **Admin RBAC Role Builder** to create and edit custom roles with a granular permission matrix.
- **Fayda QR & Passport MRZ Scanning (On-Device):**
  - **Fayda QR:** Decoded locally with `@undecaf/zbar-wasm` to extract the visitor photo (`image/webp`), full name, FIN, sex, and date of birth.
  - **Passport / ID MRZ:** Parsed locally with self-hosted `tesseract.js` + ICAO 9303 check-digit validation.
  - **Visitor Clearance Card (No Name Tags):** Displays the visitor's photo, identity details, destination department, and explicit premise entry status (**WELCOME TO PREMISE** vs **PENDING** / **SENT BACK** / **NOT WELCOME — ENTRY DENIED**).
- **Door Security Entry Requests:** Gatekeepers and security officers can scan a walk-in visitor's Fayda QR or Passport, select the exact destination department, and send an immediate entry request + bot notification.
- **Bot Integration (Telegram + Webhook):** Encrypted-at-rest bot tokens/secrets (`AES-256-GCM`), per-department Telegram chat routing, arrival & door-request alerts, test button, and delivery logs.
- **History & Audit Trail:** Searchable, paginated visit history and chronological audit timeline scoped by RBAC permissions.
- **Security Hardening:** Helmet CSP, strict CORS allowlist, Zod input/env validation, rate limiting, AES-256-GCM credential encryption, SVG/XSS photo sanitization, and privacy-hardened public pass lookup.

## Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

Seeded accounts (all passwords ≥ 8 chars):
- **Admin:** `+251900000001` / `admin1234`
- **Dept Lead (Engineering):** `+251900000002` / `lead1234`
- **Gatekeeper:** `+251900000003` / `gate1234`
- **Door Security:** `+251900000004` / `sec12345`

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

## Verification

- Backend tests: `cd backend && npm test`
- Frontend lint, unit tests, and build: `cd frontend && npm run lint && npm test && npm run build`
