/**
 * @fileoverview Shared persona fixture for tests that need a valid `Persona`.
 */
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import { PersonaSchema, type Persona } from "@/features/persona/schema";

/**
 * Builds a valid persona with the optional fields filled in, so tests only spell out the fields
 * they care about. Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture.
 * @returns A schema-parsed persona.
 */
export function createTestPersona(overrides: Partial<z.input<typeof PersonaSchema>> = {}): Persona {
    return apply(PersonaSchema, {
        id: "persona-1",
        name: "아리스",
        description: "호기심 많은 사용자",
        note: "테스트용 페르소나",
        assets: { assets: [] },
        allowLowLevelAccess: false,
        ...overrides,
    });
}
