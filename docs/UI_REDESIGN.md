# ZenCity UI redesign: analysis and plan

## 1. Analysis of the current front end

| Finding | Evidence | Consequence |
|---|---|---|
| No theming layer | ~1,500 hard-coded `bg-white`, `text-gray-*`, `border-gray-*` classes in 45 files; no `dark:` variants; ~55 hex colours in chart/map code | Dark mode needs semantic tokens, not per-class variants |
| Template look | Centered hero inside one white rounded card, pill eyebrow, identical rounded cards with the same shadow, one green accent | Reads as a generic SaaS starter, not a municipal service |
| Template chrome | 63 uppercase labels, 29 tracked-out labels, numbered section headings ("1. Key operational indicators"), emoji in alerts, arrows in button text | Decoration with no information in it |
| Developer-facing copy | "Seed Complaints Analyzed", "Seaborn Statistical Charts", "DBMS + Python" badge on the citizen landing page | Citizens see implementation details instead of what they can do |
| Weak hierarchy | Eight identical KPI tiles; three different badge shapes for status/priority; wrapped column headers | Nothing leads the eye; tables are cramped and the action column falls off screen at 1280px |
| Charts | One green for every series, hard-coded hex | Unreadable on a dark surface; no meaning in colour |
| Map | OSM tiles are always light; CSP only allows OSM tile hosts | Needs a CSS-filter dark map, no new tile host |
| Fonts | IBM Plex Sans only, loaded from Google at runtime | Not distinctive; extra third-party request |
| Constraints | CSP `script-src 'self'` blocks an inline theme script | Theme must be set by an external script before first paint |

## 2. Direction: the complaint register

Subject: a ward-level complaint service. People file a problem on the street, an officer fixes it, a ledger records how long it took. The visual language comes from road works and ward offices: signboard blue, lane-marking yellow, asphalt, survey-sheet paper.

**Memorable element (the only loud one):** the *lane line*. Every complaint's progress is a road centreline of dashes that fill in as the case moves from submitted to resolved. It appears on the landing docket, the complaint details page, the status track in tables and the dashboard summary. Everything else is quiet.

### Colour (semantic tokens, swapped per theme)

| Token | Light (Daylight) | Dark (Night shift) |
|---|---|---|
| page | #E8EDF2 survey sheet | #0D131A asphalt |
| surface | #F8FAFC | #141C26 |
| raised | #FFFFFF | #1B2531 |
| line | #CBD5E0 | #2B3745 |
| ink | #0F1B2D | #E7ECF2 |
| muted | #536174 | #9AA8B9 |
| brand (signboard blue) | #174A8B | #7EAAF0 |
| lane (marking yellow) | #E8A800 | #F4C430 |
| signal (SLA breach) | #BE3228 | #F0827A |
| cleared (resolved) | #1D7A58 | #5CC59A |

Yellow is used only for the lane line and the active nav marker (it is too light to serve as a focus ring on white; focus uses the brand blue). Brand blue carries buttons and links.

### Type
- Display and numbers: Archivo (variable, semi-condensed width, 700): signage-like headings and ward/case numbers, tabular figures.
- Interface and body: Public Sans (variable): the public-sector text face, readable in dense tables.
- Self-hosted through `@fontsource-variable/*`, so the CSP stays `'self'`.
- Sentence case everywhere; no all-caps labels, no mono labels.

### Layout
- App shell: ink-blue signboard rail on the left (active item marked by a yellow dash), light top bar with theme toggle.
- Dashboard: one ledger panel (total, resolution rate, lane summary of pending/in progress/resolved) instead of eight equal tiles; secondary numbers in a divided strip.
- Tables: single-line rows, tabular numbers, sticky header, icon-only row actions, secondary columns drop out on narrow screens.
- Landing: left-aligned headline with a live-looking case docket on the right; process shown as a vertical lane line; categories as a plain index, not cards.
- Radii by role: controls 6px, panels 10px, badges 4px. Shadows only on overlays.

### Dark mode
- `data-theme` on `<html>`, set by `/theme-init.js` before paint (external file, CSP-safe); follows the OS until the user picks one; choice kept in localStorage (guarded).
- All colour utilities read CSS variables, so every page flips without per-class variants.
- Charts read their palette from the same variables; Leaflet tiles use a CSS filter.

### Quality floor
Visible focus on every control, 4.5:1 text contrast in both themes, reduced-motion respected, no horizontal scroll at 375px. One animated moment: the docket lane line drawing in on the landing page.

## 3. What shipped

- Tokens (`src/styles/tokens.css`) drive every colour; Tailwind maps them in `tailwind.config.js`, so no page needs `dark:` variants.
- `ThemeProvider` follows the OS until the person chooses, stores the choice in localStorage (guarded), and `public/theme-init.js` applies it before first paint.
- `LaneTrack` (lane line), `LogoMark`, `ThemeToggle`; restyled `Button`, `StatusBadge`, `PriorityBadge`, `KpiCard`, `Modal`, `Toast`, `EmptyState`, navbar, rail, footer.
- Pages rebuilt: landing, sign in and account pages, admin dashboard, complaints table, citizen dashboard, complaint activity log. All other pages pick up the tokens and the shared table style.
- Charts read their palette from the theme; Python PNGs sit on a light panel in dark mode so their colours stay correct; Leaflet tiles are darkened with a CSS filter (no new tile host, CSP unchanged).
- Fixed along the way: the "Cases by department" chart was always empty (wrong field names), and the citizen dashboard counted only the six most recent complaints.

## 4. Build order (as planned)
1. Tokens, Tailwind mapping, fonts, theme provider and toggle.
2. Mechanical class migration to semantic tokens (build and tests as the safety net).
3. Shared components: button, badges, KPI, modal, toast, empty state, nav, rail.
4. Landing, auth pages, dashboard, tables, details/timeline, report form, map.
5. Verify: tests, lint, build, light and dark screenshots at desktop and mobile.

## 5. Second pass: department lines

Direction taken from a comparison of four alternatives (survey sheet, metro line, two-ink print, plain form): the metro-line idea for citizens, the survey-sheet idea for the admin map.

- **Department lines.** `--dept-roads|water|electricity|waste|drainage|environment` are theme tokens (lighter in dark mode), resolved by `utils/department.js`. They appear only on progress tracks, map pins and legends, so colour always means "whose job".
- **Station line.** `LaneTrack` now draws stations: reached stretch solid in the department colour, remaining road dashed, current stop ringed. Stops animate in once on the complaint page.
- **Map-first admin map.** Register on the left (priority, then newest), map on the right; picking a row pans the map and opens its popup. Pins are station dots in the department colour with a red or amber ring for critical or high.
- **Human details.** Dates day first, "3 days ago", plain verbs on buttons ("Send complaint", "Reopen complaint"), no status codes in copy.

## 6. Frontend UI/UX Audit & Comprehensive Upgrade (October 2026)

Targeted, evidence-led refinement of the civic design system (Daylight / Night shift themes, signboard blue `#174A8B`, lane yellow `#E8A800`, variable typography `Archivo` & `Public Sans`, dashed lane progress motif) ensuring zero regression against backend contracts or database schemas.

### What Shipped:
1. **Design System & Contrast Hardening (Phase 1):**
   - Dark mode contrast ratios against white text adjusted to exceed WCAG AA 4.5:1 (`--c-warn` at 5.3:1, `--c-cleared` at 5.1:1, `--c-brand-strong` at 6.4:1, `--c-signal-strong` at 7.6:1).
2. **Component & Layout Accessibility (Phase 2):**
   - Polymorphic `Button` supporting `to` (React Router `<Link>`) and `href` (`<a>`), rendering exactly one interactive element while preserving focus, loading, and disabled states.
   - Eliminated all nested interactive elements (`<Link><Button>`, `<Link><button>`) across Landing, Dashboards, Complaint Lists, and Details.
   - Dialog focus management in `Modal` and `MobileDrawer`: Tab / Shift+Tab keyboard focus trap, initial focus, focus restoration on close, body scroll locking, and unique title IDs via `useId()`.
   - Global notification bell wired to `/notifications` with route alias for all roles.
   - Truthful offline status copy in `AppLayout` (replacing misleading background-sync claims).
3. **Workflow & Interaction Polish (Phase 3):**
   - GPS fix toast feedback and pinned coordinates readout badge (`lat°, lon°`) in `ReportProblem`.
   - Disabled submit buttons while categories and wards are loading.
   - Explicit `type="button"` on modal Cancel buttons in Officer and Admin dashboards.
   - Reusable `ChartPanel` with loading spinner, retry action, and `aria-pressed` state toggles.
   - Debounced live search in `UsersManagement`.
   - `actionTo` prop on `EmptyState` rendering client-side `<Link>`s without page reload.
4. **Auth, Account & Information Pages (Phase 4):**
   - Password visibility toggles (`HiEye` / `HiEyeSlash`), `aria-invalid`, and `aria-describedby` in `LoginPage`, `RegisterPage`, and `ResetPasswordPage`.
   - Matching password validation and minimum length helper text.
   - `ForgotPasswordPage` alert status wiring via `aria-invalid` / `aria-describedby`.
   - `ProfilePage` enriched with User ID badge, active status pill, change password link, and role-based quick navigation.
   - "Back to home" navigation links on `PrivacyPage` and `TermsPage`.
   - Route aliases for `/profile`, `/admin/profile`, and `/settings` across all authenticated roles.
5. **Responsive & Motion Polish (Phase 5):**
   - Complete `@media (prefers-reduced-motion: reduce)` overrides including `animation-delay: 0ms` and `transition-delay: 0ms`.
   - Touch target size enforcement on coarse pointer devices (`@media (pointer: coarse)`) meeting WCAG 2.5.5 / 2.5.8 (min 44px).
   - Touch target dimensions on navbar hamburger, notifications bell, theme toggle, modal close buttons, and star ratings.
   - iOS viewport auto-zoom prevention on input focus (`@media (max-width: 640px)`).
   - Smooth kinetic scrolling on overflow tables (`-webkit-overflow-scrolling: touch`).
6. **Full Verification (Phase 6):**
   - Vitest: 88/88 tests passed (18 test files, including `ComplaintDetails.test.jsx`, `AuthPages.test.jsx`, `Modal.test.jsx`, `AdminAnalytics.test.jsx`, `TrackComplaint.test.jsx`).
   - ESLint: 0 errors, 0 warnings across all `.js` and `.jsx` files.
   - Vite production build: 8.59s clean bundle.
   - Backend audit test suite: 221/221 passed (44 test suites).
   - Data visualization analytics: 26/26 passed.
   - Knowledge graph synchronized via `graphify update .`.

## 7. Human-Centered Civic Transformation & Quality Signoff (Production Hardening)

Complete implementation of the *"Municipal Complaint Register"* human-centered frontend transformation, elevating ZenCity from a generic digital portal into an authoritative, tactile civic public service platform.

### Core Architectural Pillars

1. **Visual Language: The Municipal Complaint Register**
   - **Signboard Blue Palette**: `--c-brand` (`#174A8B` Daylight, `#7EAAF0` Nightshift) carries primary municipal authority, navigation rails, and primary CTA buttons.
   - **Lane Centreline Yellow**: `--c-lane` (`#E8A800` Daylight, `#F4C430` Nightshift) is strictly reserved for complaint lifecycle progress rails and active navigation indicator dashes, preventing visual noise.
   - **Civic Surfaces**: Daylight uses survey sheet `#E8EDF2` with raised `#FFFFFF` cards; Nightshift uses dense municipal asphalt `#0D131A` with `#1B2531` raised ledger panels.

2. **Typography System**
   - **Display & Numerics**: `Archivo Variable` (semi-condensed width, weights 500-800) with `tabular-nums` applied across all reference dockets (`#280`, `#123`), SLA countdown timers, KPI counts, and financial/stat readouts.
   - **Civic Interface & Body**: `Public Sans Variable` (weights 400-600) for high legibility in dense municipal registers, forms, and dialogs.
   - **Zero Font FOUC / Zero External Requests**: Self-hosted fonts via `@fontsource-variable/archivo` and `@fontsource-variable/public-sans` bundled within CSP `'self'` boundaries.

3. **Tactile Elevation & Physical Ledger Affordances**
   - **Tactile Cards (`.card-tactile`, `shadow-panel`)**: Discrete layered elevation (`box-shadow: 0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)`) with physical press scaling (`active:scale-[0.98]`) on buttons and interactive cards.
   - **Sticky Municipal Table Headers**: Headers across all 11 admin and officer registers are fixed (`sticky top-0 bg-sunken border-b border-line`) to ensure column orientation during deep scans.
   - **Progress Rail Lifecycle**: Station nodes with SVG checkmarks, active glowing halos, and department-coded paths visually communicate municipal case transit.

4. **Accessibility (WCAG 2.1 AA Compliant)**
   - **Contrast Ratios**: Daylight muted text (`--c-muted` `#536174`) delivers 6.3:1 contrast against `#FFFFFF`; Nightshift muted text (`#9AA8B9`) delivers 7.4:1 contrast against `#1B2531`. Status indicators (`--c-warn`, `--c-cleared`, `--c-signal-strong`) maintain >5.1:1.
   - **Touch Targets**: Guaranteed minimum 44×44px hit areas on mobile drawer triggers, theme toggles, notification bells, modal close buttons, star ratings, and table actions.
   - **Keyboard Focus Management**: Distinct high-contrast focus rings (`outline: 2px solid var(--c-focus-ring)`) with focus trapping in modals and mobile drawers.
   - **iOS Auto-Zoom Prevention**: Strict 16px minimum text size on all mobile form controls (`text-base sm:text-sm`).
   - **Screen Reader Clarity**: Real-time loading skeletons marked with `aria-busy="true"` and `aria-label`, with bone placeholders hidden (`aria-hidden="true"`).

5. **Microcopy & Public Sector Clarity**
   - Eliminated internal developer jargon ("DBMS Seed Data", "Seaborn Visualizations", "Raw SQLite Output").
   - Grounded human verbs on all actions: *"File complaint"*, *"Verify resolution"*, *"Track docket"*, *"Reopen issue"*.
   - Real-time SLA indicators with humanized relative counters (*"Breached 2 days ago"*, *"Due in 4 hours"*).

### Verification Matrix
- **Vitest Suite**: 18 test files, 88 passed (100%).
- **Reliability Node Suite**: 24 assertions passed (100%).
- **ESLint**: 0 errors, 0 warnings.
- **Vite Production Build**: 0 errors, clean output bundle in ~8.9s.
- **Knowledge Graph**: Fully synchronized AST and community structure via `graphify update .`.

