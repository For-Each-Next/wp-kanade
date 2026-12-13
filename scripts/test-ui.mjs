/**
 * @file scripts/test-ui.mjs
 * Purpose: Run browser regressions with temporary reports and no live wiki writes.
 * Contents: Browser-suite selection, temporary outputs, and cleanup.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNode } from './run-command.mjs';

const output = await mkdtemp(join(tmpdir(), 'kanade-ui-'));
const loopbackBypass = [
    process.env.no_proxy,
    process.env.NO_PROXY,
    '127.0.0.1',
    'localhost',
]
    .filter(Boolean)
    .join(',');
try {
    await runNode(
        [
            fileURLToPath(import.meta.resolve('@playwright/test/cli')),
            'test',
            ...process.argv.slice(2),
            '--output',
            output,
            '--last-failed-file',
            join(output, 'last-run.json'),
        ],
        {
            env: {
                ...process.env,
                NO_PROXY: loopbackBypass,
                no_proxy: loopbackBypass,
                PLAYWRIGHT_HTML_OUTPUT_DIR: join(output, 'html'),
                PLAYWRIGHT_HTML_OPEN: 'never',
                PLAYWRIGHT_BLOB_OUTPUT_DIR: join(output, 'blob'),
                PLAYWRIGHT_JSON_OUTPUT_FILE: join(output, 'results.json'),
                PLAYWRIGHT_JUNIT_OUTPUT_FILE: join(output, 'results.xml'),
            },
        },
    );
} catch (error) {
    console.error(error.message);
    process.exitCode ||= 1;
} finally {
    await rm(output, { recursive: true, force: true });
}
