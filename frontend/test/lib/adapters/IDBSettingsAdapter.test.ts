import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { IDBSettingsAdapter } from "@/lib/adapters/storage/settings/IDBSettingsAdapter";
import { createTestSettings } from "@test/utils/settings";
import { useFreshArisuDb } from "@test/utils/idb";

describe("IDBSettingsAdapter", () => {
    const adapter = new IDBSettingsAdapter();
    useFreshArisuDb();

    const defaults = {
        advanced: { debug: false, experimental: false },
        llmConfigs: [],
        prompt: { generationPrompt: "You are a helpful assistant." },
    };

    it("returns the defaults when nothing is stored", async () => {
        const got = await adapter.getSettings();

        expect(got).toMatchObject({ theme: "system", activePersonaId: null, ...defaults });
    });

    it("saves and retrieves settings, leaving the other fields at their defaults", async () => {
        const longId = "persona-123".repeat(50);
        await adapter.saveSettings(createTestSettings({ theme: "dark", activePersonaId: longId }));

        const got = await adapter.getSettings();

        expect(got).toMatchObject({ theme: "dark", activePersonaId: longId, ...defaults });
    });
});
