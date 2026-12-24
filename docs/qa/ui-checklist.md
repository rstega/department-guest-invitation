# UI Verification Checklist

Every screen and interactive control verified against `DESIGN.md`, `oxlint`, Vitest/RTL, and `impeccable detect`.

## Screens
- [x] **Login / Staff Sign-In (`Login.jsx`)**
  - [x] Phone number or email input + password + show/hide toggle
  - [x] Loading lock (`aria-busy`, disabled during submit)
  - [x] Accessible error banner (`role="alert"`)
  - [x] Quick demo account fillers
  - [x] Switch to Public Pass Lookup
- [x] **Department Dashboard (`DepartmentDashboard.jsx`)**
  - [x] Visitor type toggle (Single / Group)
  - [x] Fayda QR scanner & Passport MRZ scanner modal pre-filling guest roster with photo preview
  - [x] Add/remove guest rows, submit & resubmit `sent_back` invitations
  - [x] Incoming Door Entry Requests section with quick Welcome (Allow) / Deny actions
  - [x] Four states (loading, empty, success, error + retry)
- [x] **Gatekeeper & Security Desk (`GatekeeperDashboard.jsx`)**
  - [x] Verify & Check-In via Fayda QR scan, Passport MRZ scan, or Pass/Phone/ID lookup
  - [x] Visitor Clearance Card showing photo, ID details, target department, and explicit Welcome / Not Welcome status (NO printable name tag)
  - [x] Door Entry Request form (scan Fayda/Passport or manual -> pick exact department -> send request + bot notification)
  - [x] Invitation review queue with department filter, Approve / Send Back (mandatory note) / Deny
- [x] **History & Audit Trail (`HistoryPage.jsx`)**
  - [x] Search by guest name, phone, ID/FIN, pass token, purpose
  - [x] Filters for department, status, source (department vs door request), check-in state, dates
  - [x] Expandable AuditLog timeline per invitation + chronological activity feed
  - [x] Pagination controls
- [x] **Admin & RBAC Management (`AdminDashboard.jsx`)**
  - [x] Departments CRUD (including optional Bot Chat ID per department)
  - [x] Staff Users CRUD (assign any built-in or custom role + department)
  - [x] Roles & RBAC builder (create/edit/delete custom roles with permission matrix checkboxes & presets)
  - [x] Bot Integration settings (Telegram Bot Token, Default Chat ID, Webhook URL/Secret, event toggles, Test Bot button, delivery logs)
- [x] **Public Pass Lookup (`GuestLookup.jsx`)**
  - [x] Lookup by `PASS-...` code with masked privacy-safe clearance status
