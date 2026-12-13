/**
 * @file playwright.config.ts
 * Purpose: Run offline browser scenarios against every interactive tool.
 * Contents: Test discovery and Chromium settings.
 */
import { globSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const projects = globSync('tests/*/ui', {
    cwd: new URL('./', import.meta.url),
})
    .sort()
    .map((testDir) => {
        const name = basename(dirname(testDir));
        return {
            name,
            testDir,
            ...(name === 'wpvg-assessor'
                ? { use: { baseURL: 'https://zh.wikipedia.org' } }
                : {}),
        };
    });

export default defineConfig({
    projects,
    testMatch: '**/ui/*.spec.{mjs,ts}',
    timeout: 30_000,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    workers: 2,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        ...devices['Desktop Chrome'],
        serviceWorkers: 'block',
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE == null
            ? {}
            : {
                  launchOptions: {
                      executablePath:
                          process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
                  },
              }),
    },
});
