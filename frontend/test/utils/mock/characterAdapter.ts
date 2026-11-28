/**
 * @fileoverview Mock character storage for tests of the character store.
 */
import { vi, type Mocked } from "vitest";
import type { ICharacterStorageAdapter } from "@/lib/interfaces/ICharacterStorageAdapter";

/**
 * Creates a character storage that is empty and accepts every write.
 * @returns A fresh mock with every method of the adapter.
 */
export function createMockCharacterAdapter(): Mocked<ICharacterStorageAdapter> {
    return {
        init: vi.fn().mockResolvedValue(undefined),
        getCharactersMetadata: vi.fn().mockResolvedValue([]),
        getAllCharacters: vi.fn().mockResolvedValue([]),
        saveCharacter: vi.fn().mockResolvedValue(undefined),
        deleteCharacter: vi.fn().mockResolvedValue(undefined),
        getCharacter: vi.fn().mockResolvedValue(undefined),
    };
}
