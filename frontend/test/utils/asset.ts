/**
 * @fileoverview Shared asset fixture.
 */
import type { AssetEntity } from "@arisutalk/character-spec/v0/Character/Assets";

/**
 * Builds a PNG asset stored in OPFS. This is a plain typed object, not schema-parsed, so tests can
 * feed it values the schema would reject (an empty `data`, a malformed URL).
 * Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture.
 * @returns An asset entity.
 */
export function createTestAsset(overrides: Partial<AssetEntity> = {}): AssetEntity {
    return {
        id: "asset-1",
        name: "portrait.png",
        mimeType: "image/png",
        data: "local://opfs/portrait.png",
        ...overrides,
    };
}
