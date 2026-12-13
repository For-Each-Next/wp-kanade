/**
 * @file src/wpvg-assessor/app/browser.ts
 * Purpose: Start the standalone Article Assessor installation.
 * Contents: Independent browser entrypoint.
 */

import { startAssessorSourceLinks, startWiki } from './startup.ts';

startAssessorSourceLinks();
startWiki();
