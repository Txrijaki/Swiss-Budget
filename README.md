# Swiss Budget Optimizer — PWA

## GitHub Pages deployment (HTTPS)
1. Create a GitHub repository, for example `swiss-budget-optimizer`.
2. Upload **all contents of this folder** to the repository root (not the containing folder).
3. Open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish the site. Its `https://<username>.github.io/<repository>/` URL uses HTTPS.

## Install on iPhone
1. Open the published HTTPS URL in Safari.
2. Tap Share → Add to Home Screen.
3. Enable “Open as Web App” if that option is shown, then tap Add.

## Included
- `index.html`, `app.css` and `js/` — the current app.
- `manifest.webmanifest` — app name, icons and standalone display mode.
- `sw.js` — caches the app shell for offline startup after the first successful load.
- `icon-192.png`, `icon-512.png` and `icon-maskable-512.png` — app icons in the root.
- `swiss-budget-optimizer-pwa.zip` — historical archive from an older version.

## Data and privacy
The app stores profiles, budgets, goals, history and expenses in browser IndexedDB. Existing browser data is migrated from the earlier storage format. Use the JSON export for backups and to transfer data to another device. For development and verification details, see [PROJECT.md](PROJECT.md).

## Updating
After uploading changed files to GitHub, the service worker cache is versioned in `sw.js`. If you change the app later, increment `CACHE_NAME` (for example `sbo-pwa-v2`) to force a fresh app-shell cache.
