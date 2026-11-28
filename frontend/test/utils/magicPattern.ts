/**
 * @fileoverview Shared context fixture for the magic pattern parser tests.
 */
import type { MagicPatternContext } from "@/lib/parsers/magicPatternParser";
import { createTestCharacter } from "@test/utils/character";

/**
 * Builds the context a magic pattern is evaluated with: a character, a persona with a description
 * and an empty chat history. Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture.
 * @returns A magic pattern context.
 */
export function createTestMagicPatternContext(
    overrides: Partial<MagicPatternContext> = {}
): MagicPatternContext {
    return {
        character: createTestCharacter({ id: "char-ctx", name: "아넬라" }),
        persona: { name: "아리스", description: "호기심 많은 사용자" },
        chat: () => [],
        ...overrides,
    };
}
