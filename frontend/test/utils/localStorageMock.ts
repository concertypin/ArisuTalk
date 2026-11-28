/**
 * @fileoverview An in-memory `Storage` for tests, as spies so calls can be asserted.
 */
import { vi } from "vitest";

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
