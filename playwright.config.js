const { defineConfig, devices } = require('@playwright/test');

const baseURL = 'http://localhost:8173';
const chromium = {
  browserName: 'chromium',
  launchOptions: { executablePath: process.env.CHROMIUM_PATH },
};

module.exports = defineConfig({
  testDir: './tests',
  use: { baseURL, timezoneId: 'Europe/Zurich' },
  projects: [
    {
      name: 'desktop-chromium',
      testIgnore: '**/*.mobile.spec.js',
      use: chromium,
    },
    {
      name: 'desktop-webkit',
      testIgnore: '**/*.mobile.spec.js',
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
    command: 'python3 -m http.server 8173 --bind 127.0.0.1',
    url: baseURL,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
