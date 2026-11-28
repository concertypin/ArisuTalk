/**
 * @fileoverview Helpers that change a global for one test and put it back when the test finishes.
 * They register the cleanup themselves, so the test needs no `afterEach`. Use them in tests that run
 * one at a time: in a `.concurrent` test, use the `onTestFinished` of the test context instead.
 */
import { onTestFinished, vi, type MockInstance } from "vitest";
import { createLocalStorageMock } from "@test/utils/localStorageMock";

/**
 * Replaces a global for the current test.
 * @param name - The global's name, such as `"fetch"`.
 * @param value - What to put there.
 */
export function stubGlobalForTest(name: string | symbol | number, value: unknown): void {
    vi.stubGlobal(name, value);
    onTestFinished(() => {
        vi.unstubAllGlobals();
    });
}

/**
 * Replaces `localStorage` with an in-memory mock for the current test.
 * @returns The mock, to assert calls or to seed values.
 */
export function stubLocalStorage(): Storage {
    const storage = createLocalStorageMock();
    stubGlobalForTest("localStorage", storage);
    return storage;
}

/**
 * Replaces the getter of a storage global for the current test, such as `localStorage` throwing the way
 * a browser with blocked site data does. It works on jsdom's accessor and only there: call it in a test
 * that did not stub the global itself. Unlike `Object.defineProperty`, `mockRestore` puts the original
 * accessor back. `window` and `globalThis` are the same object under jsdom.
 * @param name - The accessor's name.
 * @param implementation - What reading the property does.
 * @returns The spy on the getter.
 */
export function stubGlobalGetter(
    name: "localStorage" | "sessionStorage",
    implementation: () => Storage
): MockInstance<() => Storage> {
    const spy = vi.spyOn(globalThis, name, "get").mockImplementation(implementation);
    onTestFinished(() => spy.mockRestore());
    return spy;
}
