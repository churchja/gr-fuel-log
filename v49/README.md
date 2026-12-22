# GR Fuel Log version 49, pinned for partner pages

GR Fuel Log itself moved to version 50 on Dec 7, 2026. These are the version 49 files, kept for the pages
that still run them: the LIMIT+1 Flex Fuel app (`limitplus1/`), its preview, and the locked company demos (`demo/`).
They share `config.js` and `icons/` with the main app. Don't edit these; move a partner page to the main app's files
when it's ready for the current version.

One exception, on Dec 22, 2026: `app.js` got version 51's date fix (a receipt never sets a fill's date), because LIMIT+1
keeps real fills. `calc.js`, `service.js` and `app.css` are untouched. The demos' sample receipt is dated today, so they
behave as before.
