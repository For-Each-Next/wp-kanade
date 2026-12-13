/** Own the shared interval between Article Assessor edit attempts. */

import type { Logger } from '#kanade-library/logging/logger.ts';
import { ASSESSMENT_EDIT_INTERVAL_MS } from '../../config/edit-pacing.ts';
import type { AssessmentSessionStore } from '../contracts/staging.ts';

type ReportEditWait = (title: string, waitSeconds: number) => void;
export type PaceAssessmentApi = (
    api: mw.Api,
    report?: ReportEditWait,
) => mw.Api;

/** Hold the wiki/account lock while the caller uses its paced API. */
export function withPacedAssessmentEdits<T>(
    session: AssessmentSessionStore,
    logger: Logger,
    operation: (paceApi: PaceAssessmentApi) => Promise<T>,
): Promise<T> {
    return session.runExclusive(async () => {
        let nextEditAt = 0;
        let pacingShared = true;

        function postponeNextEdit(): void {
            nextEditAt = Date.now() + ASSESSMENT_EDIT_INTERVAL_MS;
            try {
                pacingShared =
                    session.writeNextEditAt != null &&
                    session.writeNextEditAt(nextEditAt) !== false;
            } catch {
                pacingShared = false;
                logger.warn('assessment.pacing.write.failed');
            }
        }

        async function waitForNextEdit(
            title: string,
            report?: ReportEditWait,
        ): Promise<void> {
            try {
                nextEditAt = Math.max(
                    nextEditAt,
                    session.readNextEditAt?.() ?? 0,
                );
            } catch {
                logger.warn('assessment.pacing.read.failed');
            }
            let remaining = nextEditAt - Date.now();
            while (remaining > 0) {
                report?.(title, Math.ceil(remaining / 1000));
                await delay(
                    report == null ? remaining : Math.min(remaining, 1000),
                );
                remaining = nextEditAt - Date.now();
            }
            postponeNextEdit();
            report?.(title, 0);
        }

        try {
            return await operation((api, report) =>
                createPacedApi(
                    api,
                    (title) => waitForNextEdit(title, report),
                    postponeNextEdit,
                ),
            );
        } finally {
            // When storage cannot share the interval, keep the lock until it expires.
            const remaining = nextEditAt - Date.now();
            if (!pacingShared && remaining > 0) await delay(remaining);
        }
    });
}

function delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function createPacedApi(
    api: mw.Api,
    beforeEdit: (title: string) => Promise<void>,
    afterEdit: () => void,
): mw.Api {
    return new Proxy(api, {
        get(target, property) {
            if (property !== 'postWithToken') {
                const value: unknown = Reflect.get(target, property);
                return typeof value === 'function'
                    ? value.bind(target)
                    : value;
            }
            return async (
                token: string,
                params: Parameters<mw.Api['postWithToken']>[1],
            ) => {
                if (params.action !== 'edit')
                    return target.postWithToken(token, params);
                await beforeEdit(
                    typeof params.title === 'string' ? params.title : '',
                );
                let response;
                try {
                    response = await target.postWithToken(token, params);
                } catch (error) {
                    try {
                        afterEdit();
                    } catch {
                        /* Preserve the original write failure. */
                    }
                    throw error;
                }
                afterEdit();
                return response;
            };
        },
    });
}
