import { test, expect, describe, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/svelte";
import PromptSettings from "@/components/settingSubpage/PromptSettings.svelte";
import { settings } from "@/lib/stores/settings.svelte";
import { userEvent } from "@testing-library/user-event";
import { fillText } from "@test/utils/user";
import { resetPromptTemplates } from "@test/utils/promptTemplate";
import { resetSettings } from "@test/utils/settings";

describe("PromptSettings", () => {
    let savedSections: typeof settings.value.prompt.promptSections;
    let savedPrompt: string;

    beforeEach(() => {
        savedSections = settings.value.prompt.promptSections;
        savedPrompt = settings.value.prompt.generationPrompt;
    });

    afterEach(() => {
        settings.value.prompt.promptSections = savedSections;
        settings.value.prompt.generationPrompt = savedPrompt;
    });

    test("prompt settings renders correctly", () => {
        render(PromptSettings);
        expect(screen.getByText("Prompt Settings")).toBeInTheDocument();
        const textarea = screen.getByRole("textbox");
        expect(textarea).toBeInTheDocument();
        expect(settings.value.prompt.generationPrompt).toBe(savedPrompt);
    });

    test("section toggle fieldset with instruction text renders", () => {
        render(PromptSettings);
        expect(screen.getByText("Prompt Sections")).toBeInTheDocument();
        expect(screen.getByText(/Toggle which sections are included/)).toBeInTheDocument();
    });

    test("section description visible when override disables a section", () => {
        settings.value.prompt.promptSections = [{ key: "character", enabled: false }];
        render(PromptSettings);
        expect(screen.getByText("Character persona (prompt.description)")).toBeInTheDocument();
    });

    test("Load Template button renders", () => {
        render(PromptSettings);
        const templateBtn = screen.getByRole("button", { name: "Load Template" });
        expect(templateBtn).toBeInTheDocument();
        const textarea = screen.getByRole("textbox");
        expect(textarea).toBeInTheDocument();
    });

    test("magic pattern syntax in help text uses correct {| ... |} form", () => {
        const { container } = render(PromptSettings);
        const helpText = container.textContent ?? "";
        expect(helpText).toContain("{| ... |}");
        expect(helpText).not.toMatch(/(?<!\{)\|\s*\.\.\.\s*\|(?!})/);
    });
});

const SECTION_LABELS = ["System Prompt", "Character", "Persona", "Lore"] as const;

describe("PromptSettings interactions", () => {
    beforeEach(async () => {
        resetSettings();
        await resetPromptTemplates();
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await resetPromptTemplates();
    });

    describe("system prompt", () => {
        test("shows the stored generation prompt and writes edits back to the settings", async () => {
            const user = userEvent.setup();
            settings.value.prompt.generationPrompt = "친절하게 답하세요.";
            render(PromptSettings);
            const textbox = screen.getByRole("textbox");
            expect(textbox).toHaveValue("친절하게 답하세요.");

            await fillText(user, textbox, "간결하게 답하세요.");

            expect(settings.value.prompt.generationPrompt).toBe("간결하게 답하세요.");
        });
    });

    describe("prompt sections", () => {
        test("shows every section as enabled when there are no overrides", () => {
            render(PromptSettings);

            for (const label of SECTION_LABELS) {
                expect(screen.getByRole("checkbox", { name: label })).toBeChecked();
            }
        });

        test("reflects a stored override for one section only", () => {
            settings.value.prompt.promptSections = [{ key: "persona", enabled: false }];
            render(PromptSettings);

            expect(screen.getByRole("checkbox", { name: "Persona" })).not.toBeChecked();
            expect(screen.getByRole("checkbox", { name: "Character" })).toBeChecked();
        });

        test("disables a section, stores the override and saves the settings", async () => {
            const user = userEvent.setup();
            render(PromptSettings);

            await user.click(screen.getByRole("checkbox", { name: "Character" }));

            expect(settings.value.prompt.promptSections).toEqual([
                { key: "character", enabled: false },
            ]);
            expect(settings.save).toHaveBeenCalledOnce();
            expect(screen.getByRole("checkbox", { name: "Character" })).not.toBeChecked();
        });

        test("re-enables a disabled section by updating its override, not adding a second one", async () => {
            const user = userEvent.setup();
            settings.value.prompt.promptSections = [
                { key: "lore", enabled: false },
                { key: "character", enabled: false },
            ];
            render(PromptSettings);

            await user.click(screen.getByRole("checkbox", { name: "Character" }));

            expect(settings.value.prompt.promptSections).toEqual([
                { key: "lore", enabled: false },
                { key: "character", enabled: true },
            ]);
            expect(screen.getByRole("checkbox", { name: "Character" })).toBeChecked();
            expect(screen.getByRole("checkbox", { name: "Lore" })).not.toBeChecked();
        });

        test("keeps overrides of other sections when one is toggled", async () => {
            const user = userEvent.setup();
            render(PromptSettings);

            await user.click(screen.getByRole("checkbox", { name: "Persona" }));
            await user.click(screen.getByRole("checkbox", { name: "Lore" }));

            expect(settings.value.prompt.promptSections).toEqual([
                { key: "persona", enabled: false },
                { key: "lore", enabled: false },
            ]);
            expect(settings.save).toHaveBeenCalledTimes(2);
        });

        test("warns that no system prompt is sent only while every section is disabled", async () => {
            const user = userEvent.setup();
            render(PromptSettings);
            const warning = "All sections are disabled. The LLM will receive no system prompt.";
            expect(screen.queryByText(warning)).not.toBeInTheDocument();

            await user.click(screen.getByRole("checkbox", { name: "System Prompt" }));
            await user.click(screen.getByRole("checkbox", { name: "Character" }));
            await user.click(screen.getByRole("checkbox", { name: "Persona" }));
            expect(screen.queryByText(warning)).not.toBeInTheDocument();
            await user.click(screen.getByRole("checkbox", { name: "Lore" }));
            screen.getByText(warning);

            await user.click(screen.getByRole("checkbox", { name: "Lore" }));
            expect(screen.queryByText(warning)).not.toBeInTheDocument();
        });
    });

    describe("template manager", () => {
        test("is hidden until requested, and can be hidden again", async () => {
            const user = userEvent.setup();
            render(PromptSettings);
            expect(
                screen.queryByRole("heading", { name: "Prompt Templates" })
            ).not.toBeInTheDocument();

            await user.click(screen.getByRole("button", { name: "Load Template" }));
            await screen.findByRole("heading", { name: "Prompt Templates" });

            await user.click(screen.getByRole("button", { name: "Hide Templates" }));
            expect(
                screen.queryByRole("heading", { name: "Prompt Templates" })
            ).not.toBeInTheDocument();
            screen.getByRole("button", { name: "Load Template" });
        });

        test("applies a template's generation prompt to the settings and saves", async () => {
            const user = userEvent.setup();
            await resetPromptTemplates({
                name: "간결",
                prompts: { system: "여기서는 무시됨", generation: "한 줄로 답하세요." },
            });
            render(PromptSettings);
            await user.click(screen.getByRole("button", { name: "Load Template" }));

            await user.click(await screen.findByRole("button", { name: "Apply template" }));

            expect(settings.value.prompt.generationPrompt).toBe("한 줄로 답하세요.");
            expect(settings.save).toHaveBeenCalledOnce();
            expect(screen.getAllByRole("textbox")[0]).toHaveValue("한 줄로 답하세요.");
        });

        test("keeps the current prompt when the applied template has no generation prompt", async () => {
            const user = userEvent.setup();
            settings.value.prompt.generationPrompt = "그대로 두세요.";
            await resetPromptTemplates({
                name: "시스템만",
                prompts: { system: "어떤 시스템 문구", generation: "" },
            });
            render(PromptSettings);
            await user.click(screen.getByRole("button", { name: "Load Template" }));

            await user.click(await screen.findByRole("button", { name: "Apply template" }));

            expect(settings.value.prompt.generationPrompt).toBe("그대로 두세요.");
        });

        test("pre-fills a new template with the current generation prompt", async () => {
            const user = userEvent.setup();
            settings.value.prompt.generationPrompt = "현재 지시문";
            render(PromptSettings);
            await user.click(screen.getByRole("button", { name: "Load Template" }));

            await user.click(await screen.findByRole("button", { name: "New Template" }));

            expect(
                screen.getByRole("textbox", { name: "Generation / Instruction Prompt" })
            ).toHaveValue("현재 지시문");
        });
    });
});
