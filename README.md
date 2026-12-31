# NEO Tracker website

Static pages for the NEO Tracker iPhone app, served by GitHub Pages at
https://max-1902.github.io/neotracker-site/

- English at the root (`index.html`, `privacy.html`, `support.html`): the App Store links point here
- Other languages in folders: `de/`, `pl/`, `fr/`, `es/`, `it/`, `nl/`, `pt-br/`, `ja/`, `ko/` (the same ten languages as the app; Portuguese browsers get `pt-br/`)
- First-time visitors to the English pages are sent to their browser's language; a language picked in the menu is remembered

## Editing

All text lives in `src/content.json`. Change it there, then rebuild and commit the generated pages:

    python3 src/build.py

The privacy policy in every language is the app's in-app policy (`PrivacyPolicyView` in AboutViews.swift) word
for word: English as written there, the other languages as translated in Localizable.xcstrings. Keep them in step
when either changes. All languages but English say that the English version applies if they differ.

The support page's questions are the app's FAQ (`FAQSection` in HomeMenuView.swift) word for word, in every
language from Localizable.xcstrings; keep them in step too.

To add a language, add its block to `src/content.json` (same keys as English) and rebuild.

## Design

- Same look as maximilianwojciechowski.com: Inter, a plain background, rounded cards, pill buttons and a green accent
- `style.css`: light and dark themes; the page follows the device, and the toggle in the top bar is remembered (like the language)
- `site.js`: the theme toggle, scroll reveals and the homepage's live "This week's flybys" chart and table,
  drawn from `data/v1/week.json` on this same site (no other requests). The chart plots UTC dates against a linear lunar-distance scale, supports keyboard and touch inspection, and follows the page theme
- `fonts/`: Inter only, self-hosted (SIL Open Font License, licence included)
- `images/`: app screenshots used on the homepage
- The App Store button links to `APP_STORE` in `src/build.py`; its text is the `soon` key in `src/content.json`

## App data (hourly)

`.github/workflows/pages.yml` publishes this website with GitHub Actions. Every hour it also
fetches NASA's NeoWs close-approach feed (`tools/neo_fetch.py`, using the `NASA_API_KEY` secret),
and publishes it next to the pages:

- `data/v1/week.json`: `detailed=true`, UTC yesterday through today+7 (the app's weekly screen)
- `data/v1/feed60.json`: `detailed=false`, UTC yesterday through today+61 (the 60-day screen)
- `data/v1/meta.json`: when it was made, and object counts

All app users read these files, so the app's NASA key is used about 11 times an hour in total.
The key is removed from NASA's responses, and the run stops before publishing if it still appears
anywhere. If a run fails, the previous website and data stay online. The app ignores data older
than 6 hours and then asks NASA directly.

GitHub's own hourly schedule is unreliable (runs start late or are skipped). As a backup, the
Cloudflare Worker in `tools/cron-worker` runs every hour at :37: if `meta.json` is 50 minutes old
or more, it starts this workflow through the GitHub API. It has no URL. Its `GITHUB_TOKEN` secret
is a fine-grained token for this repository only, with Actions read and write; if it expires,
create a new one and run `npx wrangler secret put GITHUB_TOKEN` in `tools/cron-worker`.
Deploy changes with `npx wrangler deploy` in that folder.
