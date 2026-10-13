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
