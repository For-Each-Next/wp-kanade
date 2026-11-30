/**
 * @file scripts/test.mjs
 * Purpose: Discover all offline unit and workflow tests from the repository root.
 * Contents: Test discovery and Node test execution.
 */
import { globSync } from 'node:fs';
import { runNode } from './run-command.mjs';

const args = process.argv.slice(2);
const files = [
    ...globSync('tests/**/*.test.{ts,mjs}', {
        cwd: new URL('../', import.meta.url),
    }),
].sort();
if (files.length === 0) throw new Error('No unit tests were found.');
try {
    await runNode(['--test', ...args, ...files]);
} catch (error) {
    console.error(error.message);
    process.exitCode ||= 1;
}
