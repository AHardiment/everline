# Everline accessibility guide for developers

Everline aims at **WCAG 2.2 Level AA**, using semantic HTML first and WAI-ARIA 1.2 only when native HTML cannot express the state. This guide explains how to keep new work accessible. The public statement lives in the app at `#/accessibility` (`src/views/AccessibilityView.tsx`).

## Standards and references

- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- WAI-ARIA 1.2: https://www.w3.org/TR/wai-aria-1.2/
- ARIA Authoring Practices: https://www.w3.org/WAI/ARIA/apg/
- Understanding WCAG 2.2: https://www.w3.org/WAI/WCAG22/Understanding/

## Design system rules

- **Colour tokens** live in `src/styles/base.css` (`--ink`, `--muted`, `--faint`, `--gold-2`, themes in `[data-theme='light']`). Do not hard-code text colours. Check new text and control colours against WCAG AA: 4.5:1 for normal text, 3:1 for large text and meaningful control boundaries.
- **Focus**: keep the global `:focus-visible` rule (2px `--gold-2` outline, 3px offset). If a component removes the outline, it must add an equally visible focus style (see `.atlas-marker:focus-visible`, `.rel-node:focus-visible`, `.constellation-canvas:focus-visible`).
- **Targets**: controls should be at least 24 × 24 CSS pixels, and preferably 44 × 44 on touch layouts.
- **Motion**: read `useReducedMotion()` or the `data-motion="reduce"` attribute. The constellation stops drifting and the timeline stops playing automatically when reduced motion is requested. Never add auto-playing animation that cannot be paused.
- **Typography and reflow**: use `clamp()` and flexible grids. Test at a 320px viewport; the page must not scroll sideways.

## Semantic HTML conventions

- Views render inside `<main className="view ...">` (App provides the `#main-content` target). Each page has one `<h1>`; sections use `<h2>`/`<h3>` in order.
- Use `<button type="button">` for actions and `<a href="#/...">` for navigation. Never put click handlers on `<div>` or `<span>`.
- Every icon-only button needs an `aria-label` or visually hidden text. Decorative icons inside a labelled button use `aria-hidden="true"`.
- When a link or button has visible text, do not add an `aria-label` that leaves out that visible text (WCAG 2.5.3). Either drop the label or include the visible text in it.
- Forms: wrap each field in `<label>` or link `htmlFor`/`id`; use `aria-describedby` for hints and errors; errors use `role="alert"` and stay next to the field.
- `<dl>` may contain only `<dt>` and `<dd>` (grouped in `<div>`). Put notes in a second `<dd className="profile-fact__note">`, never a `<small>`.
- SVG with interactive children must use `role="group"` with a label, never `role="img"` (an image hides its children from assistive technology).

## Keyboard and dialog patterns

- Dialogs (`WelcomeDialog`, `SearchOverlay`, `TreeManager`, `SettingsPanel`, `ProfilePanel`, `PersonEditor`) use `role="dialog"`, `aria-modal="true"`, an accessible name, a focus trap, Escape to close, and return focus to the opener. Keep this pattern for new dialogs.
- Custom SVG buttons (atlas markers in `AtlasView.tsx`, relationship nodes in `ProfilePanel.tsx`) use `role="button"`, `tabIndex={0}`, Enter/Space activation, and arrow-key movement between items.
- Drag or drop must always have a click/keyboard alternative (the CSV upload drop zone is a `<button>` that opens the file picker).
- Do not build custom tabs, comboboxes or menus when native controls work. The search overlay uses a plain text input plus a list of buttons and handles ArrowUp/ArrowDown/Enter on the input.

## Accessible names and live regions

- Imported data (names, places) comes from users. Never put untrusted data in `aria-label` alone if the same words are visible; build labels from the same strings shown on screen.
- Dynamic results use small live regions: `role="status"`/`aria-live="polite"` for counts and import results, `role="alert"` for errors. Do not announce every keystroke or hover.
- Complex views (constellation, atlas, timeline) are visual. Always keep an equivalent text route: People, Search and the profile panel contain every life and place fact.

## Testing

1. `npm run build && npm run preview` in one terminal, then `npm run a11y` in another. `scripts/a11y-audit.mjs` runs axe-core 4 in headless Chrome against WCAG 2.0/2.1/2.2 A and AA rules for all routes, the profile panel and the main dialogs in dark and light themes, and checks 320px reflow. It exits 1 on serious or critical violations. Set `CHROME_PATH` or `A11Y_URL` if needed.
2. Check keyboard use by hand: Tab from the top, skip link first, visible focus everywhere, Escape closes dialogs, focus returns, arrow keys work on atlas markers, relationship nodes and search.
3. Check the browser zoom at 200% and 400%, the light and dark themes, and with reduced motion on.
4. Test at least one screen reader (VoiceOver on macOS, or NVDA on Windows) before claiming screen reader support.
5. `eslint-plugin-jsx-a11y` does not yet accept ESLint 10 (peer dependency conflict), so lint does not include its rules. Add it when it supports ESLint 10.

## Known limitations (as of 22 December 2026)

- Screen reader testing (VoiceOver, NVDA, JAWS, TalkBack) has not been done.
- Tested only in headless Chrome on macOS. Firefox, Safari, Windows and mobile are untested.
- No manual keyboard walkthrough of every view yet; automated axe checks and an Escape-key check passed.
- Contrast over gradients and translucent glass panels cannot be fully checked by axe and needs manual verification.
- No automated accessibility check runs in GitHub Actions; `npm run a11y` is a local check that needs Chrome and a preview server.

When you fix a known issue or find a new one, update `src/views/AccessibilityView.tsx` and this file.
