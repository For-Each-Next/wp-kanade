/**
 * @file src/wpvg-assessor/app/browser.ts
 * Purpose: Start the standalone Article Assessor installation.
 * Contents: Independent browser entrypoint.
 */

import { startPetScan, startWiki } from './startup.ts';

startPetScan();
startWiki();
