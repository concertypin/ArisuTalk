/**
 * @fileoverview Shared replace hook fixture.
 */
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import {
    ReplaceHookEntitySchema,
    type ReplaceHookEntity,
} from "@arisutalk/character-spec/v0/Executables";

/**
 * Builds a case-insensitive string hook that turns a greeting into a reply. A regex hook is
 * `createTestHook({ input, output, meta: { type: "regex", flag: "g" } })`. Each call returns a fresh
 * object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture. `meta` replaces the whole value.
 * @returns A schema-parsed replace hook.
 */
export function createTestHook(
    overrides: Partial<z.input<typeof ReplaceHookEntitySchema>> = {}
): ReplaceHookEntity {
    return apply(ReplaceHookEntitySchema, {
        input: "안녕",
        output: "반가워",
        meta: { type: "string", caseSensitive: false },
        ...overrides,
    });
}
