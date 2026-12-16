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
- `index.html` — app, adapted for PWA installation.
- `manifest.webmanifest` — app name, icons and standalone display mode.
- `sw.js` — caches the app shell for offline startup after the first successful load.
- `icons/` — app icons.

## Data and privacy
The app continues to store its budget data in browser `localStorage`. This PWA package does not add cloud sync or a server-side database. Data is not automatically shared between devices. Keep using the app's JSON export as a backup.

## Updating
After uploading changed files to GitHub, the service worker cache is versioned in `sw.js`. If you change the app later, increment `CACHE_NAME` (for example `sbo-pwa-v2`) to force a fresh app-shell cache.
