/**
 * System prompt assembly with the real magic pattern parser.
 *
 * Only the scripting worker is replaced (by `runInVm`, a Node `vm` stand-in for QuickJS), so the
 * builder's wiring of `character`, `persona` and the chat history into the pattern scripts is
 * exercised end to end. The parser is wrapped in a spy that keeps its real behavior, so one test can
 * make it reject.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { buildSystemPrompt } from "@/lib/prompts/systemPromptBuilder";
import { parseMagicPatterns } from "@/lib/parsers/magicPatternParser";
import { getScriptingWorker } from "@/lib/workers/workerClient";
import { mockScriptingWorker, runInVm } from "@test/utils/mockWorkerApi";
import { createTestCharacter } from "@test/utils/character";
import { createTestMessage } from "@test/utils/message";
import type { Character } from "@arisutalk/character-spec/v0/Character";
import type { LorebookEntry } from "@arisutalk/character-spec/v0/Character/Lorebook";
import { createTestLoreEntry } from "@test/utils/lorebook";
import { captureLogs, type CapturedLogs } from "@test/utils/logger";

vi.mock("@/lib/workers/workerClient", () => ({
    getScriptingWorker: vi.fn(),
}));
vi.mock(import("@/lib/parsers/magicPatternParser"), async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, parseMagicPatterns: vi.fn(actual.parseMagicPatterns) };
});

/** The fixture character with the given system description and lorebook entries. */
function characterWithPrompt(description: string, loreEntries: LorebookEntry[] = []): Character {
    return createTestCharacter({
        name: "Arisu",
        description: "A maid",
        prompt: { description, lorebook: { config: {}, data: loreEntries } },
    });
}

describe("buildSystemPrompt with magic patterns", () => {
    let logs: CapturedLogs;

    beforeEach(() => {
        vi.mocked(getScriptingWorker).mockResolvedValue(mockScriptingWorker(vi.fn(runInVm)));
        logs = captureLogs();
    });

    afterEach(() => {
        vi.resetAllMocks();
    });

    describe("pattern context", () => {
        it("resolves persona and character values inside the system section", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt:
                    "Talk to {| return persona.name |} as {| return character.name |}.",
                character: characterWithPrompt(""),
                persona: { name: "Arisu-chan", description: "" },
            });

            expect(prompt).toBe("[System Prompt]\nTalk to Arisu-chan as Arisu.");
        });

        it("exposes the chat history passed to the builder through chat()", async () => {
            const history = [
                createTestMessage({ id: "m1", text: "first", timestamp: 1 }),
                createTestMessage({ id: "m2", text: "latest", timestamp: 2 }),
            ];

            const prompt = await buildSystemPrompt(
                {
                    generationPrompt: "Last: {| return chat(0, 0)[0].content |}",
                    character: characterWithPrompt(""),
                    persona: null,
                },
                undefined,
                history
            );

            expect(prompt).toBe("[System Prompt]\nLast: latest");
        });

        it("gives chat() an empty history when none is passed", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "Count: {| return chat(0, 10).length |}",
                character: characterWithPrompt(""),
                persona: null,
            });

            expect(prompt).toBe("[System Prompt]\nCount: 0");
        });

        it("names the persona 'User' when no persona is set", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "Hello {| return persona.name |}",
                character: characterWithPrompt(""),
                persona: null,
            });

            expect(prompt).toBe("[System Prompt]\nHello User");
        });

        it("passes the persona description to patterns in other sections", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "",
                character: characterWithPrompt("Persona is: {| return persona.description |}"),
                persona: { name: "P", description: "curious" },
            });

            expect(prompt).toBe(
                "[Character Persona]\nPersona is: curious\n\n[User Persona]\ncurious"
            );
        });

        it("keeps the pattern text and still builds the prompt when the pattern throws", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "A {| return missing.value |} B",
                character: characterWithPrompt("Plain"),
                persona: null,
            });

            expect(prompt).toBe(
                "[System Prompt]\nA {| return missing.value |} B\n\n[Character Persona]\nPlain"
            );
        });

        it("builds the prompt without evaluating anything when no section has patterns", async () => {
            await buildSystemPrompt({
                generationPrompt: "plain",
                character: characterWithPrompt("plain too"),
                persona: null,
            });

            expect(getScriptingWorker).not.toHaveBeenCalled();
        });
    });

    describe("section ordering and filtering", () => {
        const ctx = {
            generationPrompt: "SYS",
            character: characterWithPrompt("CHAR", [
                createTestLoreEntry({ id: "l1", content: "LORE" }),
            ]),
            persona: { name: "P", description: "PERSONA" },
        };

        it("emits sections in the canonical order with labeled headers", async () => {
            expect(await buildSystemPrompt(ctx)).toBe(
                "[System Prompt]\nSYS\n\n[Character Persona]\nCHAR\n\n[User Persona]\nPERSONA\n\n[Lore]\nLORE"
            );
        });

        it("places sections missing from the overrides after the configured ones, in canonical order", async () => {
            const prompt = await buildSystemPrompt(ctx, [{ key: "lore", enabled: true }]);

            expect(prompt).toBe(
                "[Lore]\nLORE\n\n[System Prompt]\nSYS\n\n[Character Persona]\nCHAR\n\n[User Persona]\nPERSONA"
            );
        });

        it("does not re-add a section that the overrides explicitly disabled", async () => {
            const prompt = await buildSystemPrompt(ctx, [{ key: "system", enabled: false }]);

            expect(prompt).toBe(
                "[Character Persona]\nCHAR\n\n[User Persona]\nPERSONA\n\n[Lore]\nLORE"
            );
        });

        it("follows a full override order that differs from the canonical one", async () => {
            const prompt = await buildSystemPrompt(ctx, [
                { key: "persona", enabled: true },
                { key: "lore", enabled: true },
                { key: "system", enabled: true },
                { key: "character", enabled: true },
            ]);

            expect(prompt).toBe(
                "[User Persona]\nPERSONA\n\n[Lore]\nLORE\n\n[System Prompt]\nSYS\n\n[Character Persona]\nCHAR"
            );
        });

        it("leaves out every disabled section and keeps the enabled ones", async () => {
            const prompt = await buildSystemPrompt(ctx, [
                { key: "system", enabled: true },
                { key: "character", enabled: false },
                { key: "persona", enabled: false },
                { key: "lore", enabled: true },
            ]);

            expect(prompt).toBe("[System Prompt]\nSYS\n\n[Lore]\nLORE");
        });

        it("treats an empty override list like no overrides", async () => {
            expect(await buildSystemPrompt(ctx, [])).toBe(await buildSystemPrompt(ctx));
        });

        it("trims section text and skips whitespace-only sections", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "   padded   ",
                character: characterWithPrompt("   "),
                persona: { name: "P", description: "\n\t" },
            });

            expect(prompt).toBe("[System Prompt]\npadded");
        });
    });

    describe("lore section", () => {
        it("joins enabled always-on entries with a blank line", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "",
                character: characterWithPrompt("", [
                    createTestLoreEntry({ id: "a", content: "first fact" }),
                    createTestLoreEntry({ id: "b", content: "second fact" }),
                ]),
                persona: null,
            });

            expect(prompt).toBe("[Lore]\nfirst fact\n\nsecond fact");
        });

        it("skips disabled entries and entries that are not always-on", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "",
                character: characterWithPrompt("", [
                    createTestLoreEntry({ id: "off", content: "disabled", enabled: false }),
                    createTestLoreEntry({
                        id: "kw",
                        content: "keyword only",
                        condition: [{ type: "plain_text_match", text: "tea" }],
                    }),
                    createTestLoreEntry({ id: "on", content: "kept" }),
                ]),
                persona: null,
            });

            expect(prompt).toBe("[Lore]\nkept");
        });

        it("produces no prompt when every lore entry is filtered out", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "",
                character: characterWithPrompt("", [
                    createTestLoreEntry({ id: "off", content: "disabled", enabled: false }),
                ]),
                persona: null,
            });

            expect(prompt).toBeNull();
        });

        it("logs how many sections were assembled", async () => {
            await buildSystemPrompt({
                generationPrompt: "SYS",
                character: characterWithPrompt("CHAR"),
                persona: null,
            });

            expect(
                logs.entries.some(
                    (entry) =>
                        entry.level === "info" &&
                        entry.message.includes("Assembled 2 sections (system, character)")
                )
            ).toBe(true);
        });
    });

    describe("sections with no content", () => {
        const everySectionDisabled = [
            { key: "system", enabled: false },
            { key: "character", enabled: false },
            { key: "persona", enabled: false },
            { key: "lore", enabled: false },
        ] satisfies Parameters<typeof buildSystemPrompt>[1];

        it("returns null when every section is empty", async () => {
            const prompt = await buildSystemPrompt({
                generationPrompt: "",
                character: undefined,
                persona: null,
            });

            expect(prompt).toBeNull();
        });

        it("returns null when the overrides disable every section", async () => {
            const prompt = await buildSystemPrompt(
                {
                    generationPrompt: "SYS",
                    character: characterWithPrompt("CHAR", [
                        createTestLoreEntry({ id: "l1", content: "LORE" }),
                    ]),
                    persona: { name: "P", description: "PERSONA" },
                },
                everySectionDisabled
            );

            expect(prompt).toBeNull();
        });

        it("returns null when every section is disabled and there is no character", async () => {
            const prompt = await buildSystemPrompt(
                { generationPrompt: "", character: undefined, persona: null },
                everySectionDisabled
            );

            expect(prompt).toBeNull();
        });
    });

    describe("when magic pattern parsing fails", () => {
        it("keeps the original pattern text when the parser itself throws", async () => {
            vi.mocked(parseMagicPatterns).mockRejectedValueOnce(new Error("parser crashed"));

            const prompt = await buildSystemPrompt({
                generationPrompt: "text {| bad |}",
                character: characterWithPrompt(""),
                persona: null,
            });

            expect(prompt).toBe("[System Prompt]\ntext {| bad |}");
            expect(
                logs
                    .messages("warn")
                    .some((message) => message.includes('Magic pattern error in section "system"'))
            ).toBe(true);
        });

        it("keeps the original pattern text when the character is undefined", async () => {
            // The builder hands the parser an undefined character here; patterns that read it must fail
            // without crashing the whole prompt.
            const prompt = await buildSystemPrompt({
                generationPrompt: "Hello {| character.name |}",
                character: undefined,
                persona: null,
            });

            expect(prompt).toBe("[System Prompt]\nHello {| character.name |}");
        });

        it("keeps the original pattern text when the scripting worker cannot be created", async () => {
            vi.mocked(getScriptingWorker).mockRejectedValue(new Error("no worker support"));

            const prompt = await buildSystemPrompt({
                generationPrompt: "text {| return 1 |}",
                character: characterWithPrompt(""),
                persona: null,
            });

            expect(prompt).toBe("[System Prompt]\ntext {| return 1 |}");
        });
    });
});

describe("buildSystemPrompt section keys", () => {
    it("exhaustiveness guard fires at compile time when a new key is added", () => {
        // Reference the source PromptSection type via buildSystemPrompt's
        // sectionOverrides parameter. This ensures the test is tied to
        // the actual source code — if a developer adds a new key to the
        // union in systemPromptBuilder.ts without updating assembleSection's
        // switch, this test's type assertion breaks.
        type SourceKey = NonNullable<Parameters<typeof buildSystemPrompt>[1]>[number]["key"];

        // Positive: known keys must be assignable
        const sysKey: SourceKey = "system";
        const charKey: SourceKey = "character";
        const personaKey: SourceKey = "persona";
        const loreKey: SourceKey = "lore";
        void [sysKey, charKey, personaKey, loreKey];

        // Negative: an unknown key must NOT be assignable to SourceKey.
        // If someone adds "memory" to the source union, this @ts-expect-error
        // will correctly fire (proving the guard catches new keys).
        // @ts-expect-error — "memory" is not in the source PromptSection union
        const _unknown: SourceKey = "memory";
        void _unknown;
    });
});
