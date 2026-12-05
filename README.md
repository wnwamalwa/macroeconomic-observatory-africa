# Macroeconomic Observatory – Africa

Early warning for emerging African economic shocks: **Detect → Trace → Simulate → Decide.**
Live at [macroeconomic-observatory-africa.vercel.app](https://macroeconomic-observatory-africa.vercel.app).

No frameworks and no packages to install. You only need Node 18+.

## Commands

```bash
npm run build   # makes dist/index.html (one self-contained page)
npm test        # checks the data rules and opens every tab in Chrome to catch errors
npm run dev     # build, then view at http://localhost:8000
```

## Where things are

| Folder / file | What it holds | How often it changes |
|---|---|---|
| `data/signals.json` | Early-warning signals, warning log, change log | **Every weekly refresh**: usually the only file you edit |
| `data/countries.json` | 54-country data (IMF WEO, World Bank WDI, UN Comtrade, UNDP HDI) | When the IMF baseline updates |
| `data/map.json` | Africa map shapes (Natural Earth) | Rarely |
| `data/kenya_sam.json` | Kenya 2024 SAM for the **Kenya SAM** tab (from [macroeconomic-observatory-kenya](https://github.com/wnwamalwa/macroeconomic-observatory-kenya)) | When the SAM is updated |
| `src/index.html` | Page layout and text | When you change wording or add a section |
| `src/styles/main.css` | Look and feel | Rarely |
| `src/js/app.js` | Models, charts, early-warning rules | When you change a model or rule |
| `src/js/sam.js` | Kenya SAM Policy Simulator (same equations as the GAMS model) | When you change the simulator |
| `api/analyst.js` | AI analyst endpoint (needs `ANTHROPIC_API_KEY` on Vercel) | Rarely |
| `tests/` | Automatic checks | When you add a rule |

## Weekly refresh

1. Edit `data/signals.json` (values, `asof`, and one new entry in `changes`).
2. Run `npm test`. It refuses a log entry resolved without evidence, and refuses any edit to a frozen model prediction.
3. Push to GitHub. Vercel publishes automatically once the checks pass.

### signals.json rules (checked by `tests/signals.test.mjs`)

- `warnLog[].outcome` is one of: `pending`, `hit`, `partial`, `false alarm`, `missed`.
- Resolve an entry only on or after its `check` date, using the named source. Fill `resolved`, `leadWeeks` and a `note` citing the evidence.
- `warnLog[].predicted` is frozen when the warning is issued. Never edit it.
- `warnLog[].actual` is filled only from official outturn data, with the source URL.
- Add one `changes` entry per refresh, listing every value changed (old → new) and its source.

## Deploying

The repository is connected to Vercel (`vercel.json`): every push to `main` goes live, and every pull request gets a preview link. GitHub Actions (`.github/workflows/ci.yml`) runs the build and tests on every push.

## History

Version 2.0 (December 2026) turned the single-file MVP into this repository. The page is unchanged: the build reproduces the 16 November 2026 draft exactly.
