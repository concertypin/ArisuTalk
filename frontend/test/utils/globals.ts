/**
 * @fileoverview Helpers that change a global for one test and put it back when the test finishes.
 * They register the cleanup themselves, so the test needs no `afterEach`. A global is shared by every
 * test in the file, so use them only in tests that run one at a time, not in `.concurrent` ones.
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
 * Removes a global, so `name in globalThis` is false, and puts it back when the test finishes.
 * `vi.stubGlobal(name, undefined)` is not enough for code that checks with `in`.
 * @param name - The global's name, such as `"matchMedia"`.
 */
export function withoutGlobal(name: string): void {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Reflect.deleteProperty(globalThis, name);
    onTestFinished(() => {
        if (original) Object.defineProperty(globalThis, name, original);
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
 * Installs a storage whose `failOn` method throws, as a browser with blocked site data or a full quota
 * does. The global is restored when the test finishes.
 * @param failOn - The storage method that throws.
 * @param error - What it throws.
 * @returns The installed storage.
 */
export function createFailingStorage(
    failOn: "getItem" | "setItem" | "removeItem",
    error: Error = new Error("storage disabled")
): Storage {
    const storage = stubLocalStorage();
    vi.mocked(storage[failOn]).mockImplementation(() => {
        throw error;
    });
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
