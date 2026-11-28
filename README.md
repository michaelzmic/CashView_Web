# CashView (web)

Personal expense and income tracker in Hebrew, for iPhone and any browser. Everything is stored on the device (localStorage); no server, no account.

Matches the Android app 1.5: offline category classifier, notes and tags, savings goals, dark mode, interactive charts, and a backup file that works in both apps.

- Run locally: `python3 -m http.server 8765`, then open http://localhost:8765
- Tests: `node --test tests/domain.test.mjs`
- Plain JavaScript with Preact + htm, no build step. `js/lexicon.js` is generated from the Android `Lexicon.kt`.

License: PolyForm Noncommercial 1.0.0 (see LICENSE). Third-party components: THIRD_PARTY_NOTICES.md.
