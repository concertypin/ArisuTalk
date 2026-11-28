import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { IDBPersonaAdapter } from "@/lib/adapters/storage/persona/IDBPersonaAdapter";
import { createTestPersona } from "@test/utils/persona";
import { useFreshArisuDb } from "@test/utils/idb";

describe("IDBPersonaAdapter", () => {
    const adapter = new IDBPersonaAdapter();
    const persona = createTestPersona();
    useFreshArisuDb();

    describe("persona CRUD", () => {
        it("returns an empty list when nothing is stored", async () => {
            expect(await adapter.getAllPersonas()).toEqual([]);
        });

        it("saves and retrieves a persona", async () => {
            await adapter.savePersona(persona);

            const all = await adapter.getAllPersonas();

            expect(all).toHaveLength(1);
            expect(all[0].name).toBe(persona.name);
        });

        it("updates an existing persona", async () => {
            await adapter.savePersona(persona);

            await adapter.updatePersona(persona.id, { ...persona, name: "수정된 이름" });

            expect((await adapter.getAllPersonas())[0].name).toBe("수정된 이름");
        });

        it("deletes a persona", async () => {
            await adapter.savePersona(persona);

            await adapter.deletePersona(persona.id);

            expect(await adapter.getAllPersonas()).toEqual([]);
        });

        it("stores several personas side by side", async () => {
            await adapter.savePersona({ ...persona, id: "p1", name: "가" });
            await adapter.savePersona({ ...persona, id: "p2", name: "나" });
            await adapter.savePersona({ ...persona, id: "p3", name: "다" });

            expect(await adapter.getAllPersonas()).toHaveLength(3);
        });

        it("overwrites a persona saved under the same id", async () => {
            await adapter.savePersona(persona);
            await adapter.savePersona({ ...persona, name: "덮어쓴 이름" });

            const all = await adapter.getAllPersonas();

            expect(all).toHaveLength(1);
            expect(all[0].name).toBe("덮어쓴 이름");
        });

        it("keeps a name with emoji and markup as is", async () => {
            const special = "Test 🎭 Persona <script>";
            await adapter.savePersona({ ...persona, name: special });

            expect((await adapter.getAllPersonas())[0].name).toBe(special);
        });
    });

    describe("active persona", () => {
        it("is null when none was set", async () => {
            expect(await adapter.getActivePersonaId()).toBeNull();
        });

        it("sets, reads and clears the active persona", async () => {
            await adapter.setActivePersonaId(persona.id);
            expect(await adapter.getActivePersonaId()).toBe(persona.id);

            await adapter.setActivePersonaId(null);
            expect(await adapter.getActivePersonaId()).toBeNull();
        });

        it("persists across adapter instances", async () => {
            await adapter.setActivePersonaId(persona.id);

            const another = new IDBPersonaAdapter();
            await another.init();

            expect(await another.getActivePersonaId()).toBe(persona.id);
        });

        // The caller is responsible for clearing the id; the adapter does not.
        it("keeps the active id when that persona is deleted", async () => {
            await adapter.savePersona(persona);
            await adapter.setActivePersonaId(persona.id);

            await adapter.deletePersona(persona.id);

            expect(await adapter.getActivePersonaId()).toBe(persona.id);
        });
    });
});
