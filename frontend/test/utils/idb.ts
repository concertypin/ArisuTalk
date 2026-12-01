/**
 * @fileoverview Helper for tests of the IndexedDB adapters, which run on `fake-indexeddb`.
 * The test file itself must start with `import "fake-indexeddb/auto"`, before any adapter import.
 */
import { beforeEach } from "vitest";
import { getArisuDB } from "@/lib/adapters/storage/IndexedDBHelper";

/**
 * Registers a hook that wipes and reopens the app database before every test.
 * @returns The shared database, to read or seed rows directly.
 */
export function useFreshArisuDb(): ReturnType<typeof getArisuDB> {
    const db = getArisuDB();
    beforeEach(async () => {
        await db.delete();
        await db.open();
    });
    return db;
}
