# Swiss Budget Optimizer

A lightweight Progressive Web App (PWA) for personal budget planning in Switzerland.

## Project files

Upload the PWA package contents to the repository root:
- `index.html` — application
- `manifest.webmanifest` — PWA manifest
- `sw.js` — offline app-shell cache
- `icons/` — install icons

## Publish with GitHub Pages

1. Open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Choose branch **main** and folder **/(root)**, then Save.
4. Wait for GitHub Pages to publish the site.
5. Open the published HTTPS URL. The app can then be installed from the browser.

> The repository is currently private. GitHub Pages availability for private repositories depends on the account plan. If Pages cannot be enabled, change repository visibility to Public under **Settings → General → Danger Zone → Change visibility**.

## PWA and offline use

The service worker caches the app shell on first successful visit. HTTPS (or localhost for development) is required for service-worker installation.

## Data

Budget data is stored locally in browser `localStorage`. This package does not provide cloud sync or cross-device synchronization. Use the app's JSON export to back up data.

## Updating the offline cache

When changing the app shell, increment the `CACHE_NAME` version in `sw.js` so installed clients fetch the updated files.
