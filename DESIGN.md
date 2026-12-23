# DESIGN.md — Visual & Interaction Contract

## 1. Aesthetic Direction: Civic Security Precision

- **DaisyUI Themes:** `corporate` (light default) and `business` / custom `gbi-light` & `gbi-dark` semantic tokens via Tailwind CSS + DaisyUI.
- **Surface Ladder:**
  - Canvas: `base-200` (`#f1f5f9` light / `#0f172a` dark)
  - Primary Cards / Panels: `base-100` (`#ffffff` light / `#1e293b` dark) with `1px solid` `base-300` borders
  - Subtle nested rows: `base-200/60`
- **Typography:**
  - UI: `IBM Plex Sans`, system-ui, sans-serif (14px–16px body, inputs ≥ 16px on mobile to prevent iOS zoom)
  - Data / Tokens / IDs / Pass Codes / Timestamps: `IBM Plex Mono` / monospace (`tabular-nums`)
- **Semantic Status Colors (Never color alone — always pair with icon + text label):**
  - **Welcome / Approved (`success`)**: Emerald green — clear premise entry authorized
  - **Pending Review (`warning`)**: Amber — awaiting department or gatekeeper action
  - **Sent Back (`warning` / orange badge)**: Needs host revision
  - **Denied / Rejected (`error`)**: Crimson red — do not admit

## 2. Layout & Spacing Tokens

- Container max width: `max-w-7xl` (`1280px`) with `px-4 sm:px-6`
- Card radius: `rounded-2xl` (`1rem`), inner row radius: `rounded-xl` (`0.75rem`)
- Touch targets: minimum `44×44px` (`min-h-11`) for all primary gate/mobile actions
- Grid gaps: `gap-4` (`16px`) or `gap-6` (`24px`)

## 3. Motion & Accessibility

- Transitions ≤ `200ms` (hard ceiling `250ms`), `ease-out`, opacity/color/border only
- Respect `@media (prefers-reduced-motion: reduce)`
- Visible keyboard focus ring (`focus-visible:outline-2 focus-visible:outline-primary`)
- No raw emojis as UI icons — use `lucide-react` exclusively
- Every async region implements all 4 states: **loading**, **success**, **empty**, **error (with retry)**
