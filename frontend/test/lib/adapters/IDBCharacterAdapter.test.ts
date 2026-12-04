import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { IDBCharacterAdapter } from "@/lib/adapters/storage/character/IDBCharacterAdapter";
import { createTestCharacter } from "@test/utils/character";
import { useFreshArisuDb } from "@test/utils/idb";

describe("IDBCharacterAdapter", () => {
    const adapter = new IDBCharacterAdapter();
    useFreshArisuDb();

    it("saves and retrieves a character unchanged", async () => {
        const character = createTestCharacter();
        await adapter.saveCharacter(character);

        expect(await adapter.getCharacter(character.id)).toEqual(character);
    });

    it("deletes a character", async () => {
        const character = createTestCharacter();
        await adapter.saveCharacter(character);

        await adapter.deleteCharacter(character.id);

        expect(await adapter.getCharacter(character.id)).toBeUndefined();
    });

    it("returns the metadata of every character", async () => {
        const character = createTestCharacter();
        await adapter.saveCharacter(character);

        const metadata = await adapter.getCharactersMetadata();

        expect(metadata).toHaveLength(1);
        expect(metadata[0]).toMatchObject({
            id: character.id,
            name: character.name,
            description: character.description,
            avatarUrl: character.avatarUrl,
        });
    });

    it("keeps a very large prompt description intact", async () => {
        const description = "가".repeat(100_000);
        const character = createTestCharacter({
            prompt: { ...createTestCharacter().prompt, description },
        });
        await adapter.saveCharacter(character);

        expect((await adapter.getCharacter(character.id))?.prompt.description).toHaveLength(
            description.length
        );
    });

    it("stores characters saved at the same time", async () => {
        const characters = Array.from({ length: 10 }, (_, i) =>
            createTestCharacter({ id: `character-${i}`, name: `캐릭터 ${i}` })
        );

        await Promise.all(characters.map((character) => adapter.saveCharacter(character)));

        expect((await adapter.getAllCharacters()).map((c) => c.id).sort()).toEqual(
            characters.map((c) => c.id).sort()
        );
    });
});
