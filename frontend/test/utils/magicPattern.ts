/**
 * @fileoverview Shared context fixture for the magic pattern parser tests.
 */
import type { Message } from "@arisutalk/character-spec/v0/Character/Message";
import type { MagicPatternContext } from "@/lib/parsers/magicPatternParser";
import { createTestCharacter } from "@test/utils/character";
import { createTestMessage } from "@test/utils/message";
import { createTestPersona } from "@test/utils/persona";

/**
 * Builds four messages, oldest first like chat history in storage: m1 is the oldest, m4 the newest.
 * Each call returns fresh messages, so tests may mutate them.
 */
export function createTestChatHistory(): Message[] {
    return [
        createTestMessage({ id: "m1", text: "하나", timestamp: 1 }),
        createTestMessage({ id: "m2", text: "둘", role: "assistant", timestamp: 2 }),
        createTestMessage({ id: "m3", text: "셋", timestamp: 3 }),
        createTestMessage({ id: "m4", text: "넷", role: "assistant", timestamp: 4 }),
    ];
}

/**
 * Builds the context a magic pattern is evaluated with: a character, a persona with a description
 * and a chat history. Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture. `history` sets the messages `chat` returns.
 * @returns A magic pattern context.
 */
export function createTestMagicPatternContext(
    overrides: Partial<MagicPatternContext> & { history?: Message[] } = {}
): MagicPatternContext {
    const { history = createTestChatHistory(), ...rest } = overrides;
    const { name, description } = createTestPersona();
    return {
        character: createTestCharacter({ id: "char-ctx" }),
        persona: { name, description },
        // Only chat(-1, 0), the whole history oldest first by the documented indexing, gets it, so a
        // parser that asks for another range gets none.
        chat: (a, b) => (a === -1 && b === 0 ? history : []),
        ...rest,
    };
}
