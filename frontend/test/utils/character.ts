/**
 * @fileoverview Shared character fixture for tests that need a valid `Character`.
 */
import type * as z from "zod";
import { CharacterSchema, type Character } from "@arisutalk/character-spec/v0/Character";

/** `T` with every field of its plain objects optional, so a test can override one nested field. */
type DeepPartial<T> = T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

function isFieldMap(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === "object" &&
        value !== null &&
        Object.getPrototypeOf(value) === Object.prototype
    );
}

/**
 * Merges plain objects field by field. Anything else (arrays, bytes, `undefined`) replaces the base value,
 * so a test's array is the whole list it wants and `{ authorsNote: undefined }` really unsets the field.
 */
function mergeFields(
    base: Record<string, unknown>,
    overrides: Record<string, unknown>
): Record<string, unknown> {
    const merged = { ...base };
    for (const [key, value] of Object.entries(overrides)) {
        const current = merged[key];
        merged[key] =
            isFieldMap(value) && isFieldMap(current) ? mergeFields(current, value) : value;
    }
    return merged;
}

/**
 * Builds a complete, realistic character: a prompt with an author note and a lorebook config, filled
 * metadata and empty collections (lorebook entries, assets and replace hooks stay empty so a test asks
 * for the ones it needs). `runtimeSetting.mem` is left unset because it is optional in the spec.
 * Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture. Nested objects are merged field by field,
 * so `{ prompt: { description } }` keeps the rest of the prompt. Arrays are replaced whole.
 * @returns A schema-parsed character.
 */
export function createTestCharacter(
    overrides: DeepPartial<z.input<typeof CharacterSchema>> = {}
): Character {
    const base = {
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
    } satisfies z.input<typeof CharacterSchema>;
    return CharacterSchema.parse(mergeFields(base, overrides));
}
