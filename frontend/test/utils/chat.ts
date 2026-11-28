/**
 * @fileoverview Shared chat fixture for tests that need a valid `LocalChat`.
 */
import { apply } from "@arisutalk/character-spec/utils";
import { ChatSchema } from "@arisutalk/character-spec/v0/Character/Chat";
import type { LocalChat } from "@/lib/interfaces";
import { FIXTURE_TIME } from "@test/utils/fixtureTime";

const DEFAULT_TITLE = "첫 번째 대화";

/**
 * Builds a valid chat with the spec defaults filled in. The optional local fields (`chatType`,
 * `participantIds`, `branchRootId`, ...) stay unset, so a storage round trip returns what was put in.
 * Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture. `name` follows `title` unless given.
 * @returns A chat with spec and local fields.
 */
export function createTestChat(overrides: Partial<LocalChat> = {}): LocalChat {
    const title = overrides.title ?? DEFAULT_TITLE;
    return {
        ...apply(ChatSchema, {
            id: "chat-1",
            characterId: "char-1",
            title,
            createdAt: FIXTURE_TIME,
            updatedAt: FIXTURE_TIME,
            ...overrides,
        }),
        name: title,
        lastMessage: FIXTURE_TIME,
        // The schema strips the local fields, so the overrides have to be put back after parsing.
        ...overrides,
    };
}
