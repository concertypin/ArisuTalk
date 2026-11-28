/**
 * @fileoverview An in-memory `Storage` for tests, as spies so calls can be asserted.
 */
import { onTestFinished, vi } from "vitest";

/**
 * Creates an in-memory `localStorage` stand-in with every method wrapped in `vi.fn()`.
 * Use {@link stubLocalStorage} from `@test/utils/globals` to also install it as the global.
 * @returns A fresh, empty storage.
 */
export function createLocalStorageMock(): Storage {
    let store: Record<string, string> = {};

    return {
        // `in` and not `||`, so a stored empty string comes back as an empty string.
        getItem: vi.fn((key: string) => (key in store ? store[key] : null)),
        setItem: vi.fn((key: string, value: string) => {
            store[key] = value.toString();
        }),
        removeItem: vi.fn((key: string) => {
            delete store[key];
        }),
        clear: vi.fn(() => {
            store = {};
        }),
        get length() {
            return Object.keys(store).length;
        },
        key: vi.fn((index: number) => {
            const keys = Object.keys(store);
            return keys[index] || null;
        }),
    };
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
    const storage = createLocalStorageMock();
    vi.mocked(storage[failOn]).mockImplementation(() => {
        throw error;
    });
    vi.stubGlobal("localStorage", storage);
    onTestFinished(() => {
        vi.unstubAllGlobals();
    });
    return storage;
}
