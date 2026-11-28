/**
 * @fileoverview Shared character fixture for tests that need a valid `Character`.
 */
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import { CharacterSchema, type Character } from "@arisutalk/character-spec/v0/Character";

/**
 * Builds a complete, realistic character: a prompt with an author note and a lorebook config, filled
 * metadata and empty collections (lorebook entries, assets and replace hooks stay empty so a test asks
 * for the ones it needs). `runtimeSetting.mem` is left unset because it is optional in the spec.
 * Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture. Nested objects replace the fixture's whole value.
 * @returns A schema-parsed character.
 */
export function createTestCharacter(
    overrides: Partial<z.input<typeof CharacterSchema>> = {}
): Character {
    return apply(CharacterSchema, {
        id: "char-1",
        specVersion: 0,
        name: "아넬라",
        description: "호기심 많고 다정한 유령 소녀",
        avatarUrl: "https://example.com/anella.png",
        prompt: {
            description: "당신은 아넬라입니다. 사용자 곁을 맴도는 호기심 많은 유령입니다.",
            authorsNote: "작가의 메모",
            lorebook: { config: { tokenLimit: 100 }, data: [] },
        },
        executables: {
            runtimeSetting: { timeout: 3 },
            replaceHooks: { display: [], input: [], output: [], request: [] },
        },
        metadata: {
            author: "테스트 작가",
            license: "MIT",
            version: "1.0.0",
            distributedOn: "https://example.com/char",
            additionalInfo: "참고 사항",
        },
        assets: { assets: [] },
        ...overrides,
    });
}
