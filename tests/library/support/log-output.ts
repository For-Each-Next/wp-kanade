import type { LogOutput } from '#kanade-library/logging/logger.ts';

export function createLogOutput(errors: unknown[][]): LogOutput {
    return {
        debug() {},
        error(...values) {
            errors.push(values);
        },
        info() {},
        warn() {},
    };
}
