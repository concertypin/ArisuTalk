/**
 * @fileoverview Shared memory fixture and time helpers for tests of the memory feature.
 *
 * Memories default to the real current time, because the store and manager compute recency from the
 * real clock and the tests must not fake `Date` (`SvelteDate` extends the `Date` present at import).
 */
import { getArisuDB } from "@/lib/adapters/storage/IndexedDBHelper";
import type { MemoryEntry } from "@/lib/types/memory";

/** One day in milliseconds. */
export const DAY_MS = 864e5;
/** One hour in milliseconds. */
export const HOUR_MS = 36e5;

/**
 * ISO timestamp `ms` milliseconds before the current time.
 * @param ms - Age in milliseconds.
 * @returns The timestamp as an ISO-8601 string.
 */
export function ago(ms: number): string {
    return new Date(Date.now() - ms).toISOString();
}

/**
 * Builds a memory of `char-1`, created and accessed just now unless overridden.
 * Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture. `id` is required.
 * @returns A memory entry.
 */
export function createTestMemory(
    overrides: Partial<MemoryEntry> & Pick<MemoryEntry, "id">
): MemoryEntry {
    return {
        characterId: "char-1",
        content: `기억 내용 ${overrides.id}`,
        type: "fact",
        timestamp: ago(0),
        importance: 0.5,
        lastAccessed: ago(0),
        ...overrides,
    };
}

/**
 * Writes entries straight into the database, as if saved in an earlier session.
 * @param entries - Memories to store.
 */
export async function seedMemories(...entries: MemoryEntry[]): Promise<void> {
    await getArisuDB().memories.bulkPut(entries);
}
