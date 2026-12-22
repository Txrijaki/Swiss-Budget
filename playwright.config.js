const { defineConfig, devices } = require('@playwright/test');

const port = process.env.PLAYWRIGHT_PORT || '8173';
if (!/^(?:[1-9]\d{0,4})$/.test(port) || Number(port) > 65535)
  throw new Error('PLAYWRIGHT_PORT must be a valid TCP port');
const baseURL = `http://127.0.0.1:${port}`;
const chromium = {
  browserName: 'chromium',
  launchOptions: { executablePath: process.env.CHROMIUM_PATH },
};

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30_000,
  globalTimeout: 600_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, timezoneId: 'Europe/Zurich' },
  projects: [
    {
      name: 'desktop-chromium',
      testIgnore: ['**/*.mobile.spec.js', 'unit/**'],
      use: chromium,
    },
    {
      name: 'desktop-webkit',
      testIgnore: ['**/*.mobile.spec.js', 'unit/**'],
      use: { browserName: 'webkit' },
    },
    {
      name: 'android-pixel-7',
      testMatch: '**/*.mobile.spec.js',
      use: { ...devices['Pixel 7'], ...chromium },
    },
    {
      name: 'android-360',
      testMatch: '**/*.mobile.spec.js',
      use: {
        ...devices['Galaxy S9+'],
        ...chromium,
        viewport: { width: 360, height: 640 },
      },
    },
    {
      name: 'webkit-iphone-13',
      testMatch: '**/*.mobile.spec.js',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'webkit-iphone-se',
      testMatch: '**/*.mobile.spec.js',
      use: { ...devices['iPhone SE'] },
    },
  ],
  webServer: {
    command: `python3 -m http.server ${port} --bind 127.0.0.1`,
    url: baseURL,
    timeout: 15_000,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
