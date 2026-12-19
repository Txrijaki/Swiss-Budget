const { defineConfig } = require('@playwright/test');

const baseURL = 'http://localhost:8173';

module.exports = defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    timezoneId: 'Europe/Zurich',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'python3 -m http.server 8173 --bind 127.0.0.1',
    url: baseURL,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
