/**
 * @fileoverview Shared lorebook entry fixture.
 */
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import {
    LorebookEntrySchema,
    type LorebookEntry,
} from "@arisutalk/character-spec/v0/Character/Lorebook";

/**
 * Builds an enabled lorebook entry that is always active. `name` and `content` follow the `id` in
 * effect unless given. Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture.
 * @returns A schema-parsed lorebook entry.
 */
export function createTestLoreEntry(
    overrides: Partial<z.input<typeof LorebookEntrySchema>> = {}
): LorebookEntry {
    const id = overrides.id ?? "entry-1";
    return apply(LorebookEntrySchema, {
        id,
        name: `로어 ${id}`,
        content: `로어 내용 ${id}`,
        condition: [{ type: "always" }],
        multipleConditionResolveStrategy: "any",
        enabled: true,
        priority: 0,
        ...overrides,
    });
}
