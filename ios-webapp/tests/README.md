# Tests

One file per feature. Run everything with `npm --prefix tests test` (needs
`npm install` once, and `npm --prefix tests ci`).

## The suite

| file | what it protects | kind |
|---|---|---|
| `ui-smoke.cjs` | the whole app in one boot: onboarding, dock, mask, day groups, sheets, drafts, undo, labels, presets, weekly page, palettes, lock, backup, converter | DOM |
| `nav-sweep.cjs` | every page renders in fa/light **and** en/dark with no `undefined`, `NaN` or raw i18n key | DOM |
| `converter.test.cjs` | the two-way converter: exchange maths + live typing, swap, target row, unpriced unit | unit + DOM |
| `personalization.test.cjs` | the motivation questions window, per-row editing, the dashboard card | DOM |
| `motivation.test.cjs` | the pure engine: normalising answers, cadence maths, milestones, reminders | unit |
| `fields-and-amounts.test.cjs` | the one-tap × on every field (RTL/LTR) + the shared amount block in every form | DOM |
| `css-scroll.test.cjs` | layout/system rules and the modules that are only source: shell scrolling, design tokens, i18n parity, SMS templates, feedback/admin, weekly page | source |
| `onboarding.test.cjs` | fresh install has no demo data, sample data is opt-in, personalisation defaults | store |
| `notices-and-customization.test.cjs` | notices have a close, keyboard follows the visual viewport, CMS takes any icon/colour | source |
| `secure.test.cjs` | encrypted-at-rest storage, authenticated backups, Jalali leap months | unit |
| `micro.test.cjs`, `cards.test.cjs`, `exchange.test.cjs`, `biometric.test.cjs`, `update.test.cjs` | one focused check each for those features | unit |

## Rules

- **One test per feature.** A new assertion belongs inside the existing test for
  that feature, not as a new `test()` — that is how the count reached 102.
- **Boot the app once.** Each DOM test is a full jsdom + vault boot (~150 ms).
  If two checks open the same sheets, they belong in the same file/boot.
- **Source greps are the cheap fallback,** for rules that cannot be seen from
  the outside (e.g. "no second `@media (max-width: 599px)` block"). Prefer a
  DOM assertion when behaviour is observable.
- `ui-smoke` and `nav-sweep` are the two that catch real regressions; keep them
  green before shipping.
