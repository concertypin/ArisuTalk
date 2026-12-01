/**
 * @fileoverview Helpers for tests that silence the `Logger` or read what it logged.
 */
import { onTestFinished, vi, type MockInstance } from "vitest";
import { Logger, type AnyLogEntry, type LogLevel } from "@common/logger/Logger";

/** Every `Logger` method that emits a log entry: the standard levels and `structured`. */
export type MutableLogLevel = LogLevel | "structured";

const ALL_LEVELS = [
    "error",
    "warn",
    "info",
    "log",
    "debug",
    "trace",
    "verbose",
    "structured",
] as const satisfies readonly MutableLogLevel[];

/** The spies {@link muteLogger} returns: one per silenced level, typed like the method it replaced. */
export type LoggerSpies<L extends MutableLogLevel> = {
    [K in L]: MockInstance<(typeof Logger)[K]>;
};

/**
 * Narrows a spy map to the record of the requested levels. An empty list stands for every level, as
 * in {@link muteLogger}, so the check then covers all of them instead of none.
 */
function hasEveryLevel<L extends MutableLogLevel>(
    spies: Partial<LoggerSpies<MutableLogLevel>>,
    levels: readonly L[]
): spies is LoggerSpies<L> {
    const expected: readonly MutableLogLevel[] = levels.length > 0 ? levels : ALL_LEVELS;
    return expected.every((level) => level in spies);
}

/**
 * Replaces `Logger` methods with no-ops for the current test, so expected errors and warnings do not
 * flood the output. A silenced method does not reach `Logger.onLog` listeners either, so a test that
 * reads the log with {@link captureLogs} must not silence the level it reads.
 * @param levels - The methods to silence. Defaults to all of them.
 * @returns The spies by level, to assert what was logged. They are restored when the test finishes.
 */
export function muteLogger<L extends MutableLogLevel = (typeof ALL_LEVELS)[number]>(
    ...levels: L[]
): LoggerSpies<L> {
    const targets: readonly MutableLogLevel[] = levels.length > 0 ? levels : ALL_LEVELS;
    const spies: Partial<LoggerSpies<MutableLogLevel>> = {};
    for (const level of targets) {
        const spy = vi.spyOn(Logger, level).mockImplementation(() => {});
        onTestFinished(() => spy.mockRestore());
        Object.assign(spies, { [level]: spy });
    }
    if (!hasEveryLevel(spies, levels)) throw new Error("muteLogger did not spy on every level");
    return spies;
}

/** What {@link captureLogs} collected. */
export type CapturedLogs = {
    /** Every entry the `Logger` emitted since the capture started, in order. */
    entries: AnyLogEntry[];
    /** The messages of the entries, optionally only those of one level. */
    messages(level?: AnyLogEntry["level"]): string[];
};

/**
 * Collects the entries the `Logger` emits until the current test finishes.
 * @returns The collected entries, which keep growing while the test runs.
 */
export function captureLogs(): CapturedLogs {
    const entries: AnyLogEntry[] = [];
    const detach = Logger.onLog((entry) => entries.push(entry));
    onTestFinished(detach);
    return {
        entries,
        messages: (level) =>
            entries
                .filter((entry) => level === undefined || entry.level === level)
                .map((entry) => entry.message),
    };
}
