// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { LocalStorageCharacterAdapter } from "@/lib/adapters/storage/character/LocalStorageCharacterAdapter";
import { createTestCharacter } from "@test/utils/character";

describe("LocalStorageCharacterAdapter", () => {
    let adapter: LocalStorageCharacterAdapter;
    const testChar = createTestCharacter();

    beforeEach(() => {
        localStorage.clear();
        adapter = new LocalStorageCharacterAdapter();
    });

    it("should save and retrieve a character", async () => {
        await adapter.saveCharacter(testChar);
        const retrieved = await adapter.getCharacter(testChar.id);
        expect(retrieved).toEqual(testChar);
    });

    it("should return undefined for non-existent character", async () => {
        const retrieved = await adapter.getCharacter("non-existent");
        expect(retrieved).toBeUndefined();
    });

    it("should list all characters", async () => {
        const char2 = { ...testChar, id: "char-2", name: "Second" };
        await adapter.saveCharacter(testChar);
        await adapter.saveCharacter(char2);

        const all = await adapter.getAllCharacters();
        expect(all).toHaveLength(2);
        expect(all).toContainEqual(testChar);
        expect(all).toContainEqual(char2);
    });

    it("should update existing character", async () => {
        await adapter.saveCharacter(testChar);
        const updated = { ...testChar, name: "Updated Name" };
        await adapter.saveCharacter(updated);

        const retrieved = await adapter.getCharacter(testChar.id);
        expect(retrieved?.name).toBe("Updated Name");
    });

    it("should delete character", async () => {
        await adapter.saveCharacter(testChar);
        await adapter.deleteCharacter(testChar.id);
        const retrieved = await adapter.getCharacter(testChar.id);
        expect(retrieved).toBeUndefined();
    });

    it("should return metadata", async () => {
        await adapter.saveCharacter(testChar);
        const meta = await adapter.getCharactersMetadata();
        expect(meta).toHaveLength(1);
        expect(meta[0].id).toBe(testChar.id);
        expect(meta[0].name).toBe(testChar.name);
    });
});

const CHARACTERS_KEY = "arisutalk_characters";

describe("LocalStorageCharacterAdapter with damaged storage", () => {
    let adapter: LocalStorageCharacterAdapter;

    beforeEach(() => {
        localStorage.clear();
        adapter = new LocalStorageCharacterAdapter();
    });

    it("treats unparseable JSON as no characters and recovers on the next save", async () => {
        localStorage.setItem(CHARACTERS_KEY, "{ definitely not json");

        expect(await adapter.getAllCharacters()).toEqual([]);

        const saved = createTestCharacter({ id: "c1", name: "Recovered" });
        await adapter.saveCharacter(saved);
        expect(await adapter.getAllCharacters()).toEqual([saved]);
    });

    it("treats a non-array payload as no characters", async () => {
        localStorage.setItem(CHARACTERS_KEY, JSON.stringify({ id: "c1", name: "Not a list" }));

        expect(await adapter.getAllCharacters()).toEqual([]);
        expect(await adapter.getCharactersMetadata()).toEqual([]);
    });

    it("skips entries without a string id or name and keeps the valid ones", async () => {
        const valid = createTestCharacter({ id: "ok", name: "Valid" });
        localStorage.setItem(
            CHARACTERS_KEY,
            JSON.stringify([null, "text", { id: "no-name" }, { name: "no-id" }, valid])
        );

        expect(await adapter.getAllCharacters()).toEqual([valid]);
        expect(await adapter.getCharacter("no-name")).toBeUndefined();
    });

    it("returns metadata containing only the public summary fields", async () => {
        const character = createTestCharacter({
            id: "c1",
            name: "Summary",
            description: "Summary description",
        });
        await adapter.saveCharacter(character);

        expect(await adapter.getCharactersMetadata()).toEqual([
            {
                id: "c1",
                name: "Summary",
                description: "Summary description",
                avatarUrl: character.avatarUrl,
            },
        ]);
    });
});
