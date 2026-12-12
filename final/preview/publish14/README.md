# Preview publishing scripts (copy of the scripts used up to 12 Dec 2026)

These build the three shareable previews (website, app, admin) and work out which files changed since the last publish.
They were kept in the session's scratch folder; this copy keeps them safe. Paths inside still point at that folder
(`S=/tmp/claude-0/.../scratchpad`, `P=$S/publish14`): set `S` and `P` to your own scratch folder before running.

- `package.sh`: runs `rebuild.sh`, then packs each preview under the 512-file limit (`pack*.py`).
- `rebuild.sh`: builds the website and app from `site/` (launch profile, preview features) and runs the public-build checks.
- `build-app.sh.current`: the latest `final/preview/build-app.sh` used by `rebuild.sh` (as `$S/final/abuild/build-app.sh`).
- Preview data (`$S/publish3/data-src`) is captured from a local API with `final/preview/capture.sh`.
- `diffpub.py website|app`: compares `before-*.md5` with `after-*.md5` and writes the publish lists `pub-*-N.json` (null = remove).
  After publishing, copy `after-*.md5` over `before-*.md5`.
- `app-index.html` / `phone.html`: the app preview's start page and phone frame.
- Admin preview: `cd admin && npm run build:demo`; publish `demo-dist/index.html` as `admin.html` with its `assets/`.
