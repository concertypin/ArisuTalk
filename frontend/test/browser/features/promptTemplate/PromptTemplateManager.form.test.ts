import { describe, it, expect, vi, onTestFinished } from "vitest";
import { screen } from "@testing-library/svelte";
import { promptTemplateStore } from "@/features/promptTemplate/stores/promptTemplateStore.svelte";
import { estimateTokens } from "@/lib/utils/tokenCounter";
import { muteLogger } from "@test/utils/logger";
import { createTestPromptTemplateDraft } from "@test/utils/promptTemplate";
import {
    fillTemplateForm,
    formField,
    openNewForm,
    renderManager,
    roleplay,
    useTemplates,
    type FieldKey,
} from "@test/utils/promptTemplateManager";

const minimal = createTestPromptTemplateDraft({ name: "최소" });

async function expectFormClosed(): Promise<void> {
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

describe("creating", () => {
    it("opens an empty form with the save button disabled", async () => {
        const user = renderManager();

        await openNewForm(user);

        screen.getByRole("dialog", { name: "New template" });
        expect(formField("name")).toHaveValue("");
        expect(screen.getByRole("button", { name: "Save Template" })).toBeDisabled();
    });

    it("keeps saving disabled while the name is only whitespace", async () => {
        const user = renderManager();
        await openNewForm(user);

        await fillTemplateForm(user, { name: "   " });

        expect(screen.getByRole("button", { name: "Save Template" })).toBeDisabled();
    });

    it("pre-fills the prompts from currentPrompts", async () => {
        const user = renderManager({
            currentPrompts: { system: "현재 설명", generation: "현재 지시문" },
        });

        await openNewForm(user);

        expect(formField("system")).toHaveValue("현재 설명");
        expect(formField("generation")).toHaveValue("현재 지시문");
        expect(formField("lore")).toHaveValue("");
    });

    it("updates the token estimate of each prompt as the user types", async () => {
        const user = renderManager();
        await openNewForm(user);
        const text = "가나다".repeat(10);

        await fillTemplateForm(user, { system: text });

        screen.getByText(`~${estimateTokens(text)} tokens`);
        // The other two prompts are still empty.
        expect(screen.getAllByText("~0 tokens")).toHaveLength(2);
    });

    it("saves the template with trimmed name and description, then closes the form", async () => {
        await useTemplates();
        const user = renderManager();
        await openNewForm(user);

        await fillTemplateForm(user, {
            name: "  내 템플릿  ",
            description: "  설명입니다  ",
            system: "해적이 되세요",
            generation: "아르르",
        });
        await user.click(screen.getByRole("button", { name: "Save Template" }));

        await expectFormClosed();
        screen.getByRole("heading", { name: "내 템플릿" });
        expect(promptTemplateStore.templates).toHaveLength(1);
        expect(promptTemplateStore.templates[0]).toMatchObject({
            name: "내 템플릿",
            description: "설명입니다",
            prompts: { system: "해적이 되세요", generation: "아르르" },
        });
    });

    it.each([
        ["saved", "Save Template"],
        ["cancelled", "Cancel"],
    ])("starts the next new template blank after one was %s", async (_, finish) => {
        await useTemplates();
        const user = renderManager({ currentPrompts: { system: "", generation: "" } });
        await openNewForm(user);
        await fillTemplateForm(user, { name: "첫째" });
        await user.click(screen.getByRole("button", { name: finish }));
        await expectFormClosed();

        await openNewForm(user);

        expect(formField("name")).toHaveValue("");
    });

    it("keeps the form open and logs when saving fails", async () => {
        await useTemplates();
        const { error } = muteLogger("error");
        const create = vi
            .spyOn(promptTemplateStore, "create")
            .mockRejectedValue(new Error("quota exceeded"));
        onTestFinished(() => create.mockRestore());
        const user = renderManager();
        await openNewForm(user);
        await fillTemplateForm(user, { name: "실패할 템플릿" });

        await user.click(screen.getByRole("button", { name: "Save Template" }));

        await vi.waitFor(() =>
            expect(error).toHaveBeenCalledWith("Failed to save prompt template", expect.any(Error))
        );
        screen.getByRole("dialog", { name: "New template" });
        expect(formField("name")).toHaveValue("실패할 템플릿");
    });
});

describe("editing", () => {
    it("opens the form with a save-changes button", async () => {
        await useTemplates(roleplay);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Edit template" }));

        screen.getByRole("dialog", { name: "Edit template" });
        expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    });

    it.each<[FieldKey, string]>([
        ["name", roleplay.name],
        ["description", roleplay.description],
        ["system", roleplay.prompts.system],
        ["generation", roleplay.prompts.generation],
        ["lore", roleplay.prompts.lore ?? ""],
    ])("fills the %s field with the template's value", async (key, value) => {
        await useTemplates(roleplay);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Edit template" }));

        expect(formField(key)).toHaveValue(value);
    });

    it("updates the existing template instead of adding a new one", async () => {
        await useTemplates(roleplay, minimal);
        const idBefore = promptTemplateStore.templates[0].id;
        const user = renderManager();

        await user.click(screen.getAllByRole("button", { name: "Edit template" })[0]);
        await fillTemplateForm(user, { name: "새 이름", generation: "새 지시문" });
        await user.click(screen.getByRole("button", { name: "Save Changes" }));

        await expectFormClosed();
        screen.getByRole("heading", { name: "새 이름" });
        expect(promptTemplateStore.templates).toHaveLength(2);
        expect(promptTemplateStore.templates[0]).toMatchObject({
            id: idBefore,
            name: "새 이름",
            prompts: { system: roleplay.prompts.system, generation: "새 지시문" },
        });
        expect(promptTemplateStore.templates[1].name).toBe(minimal.name);
    });

    it("does not touch the stored template while the edit is unsaved", async () => {
        await useTemplates(roleplay);
        const user = renderManager();
        await user.click(screen.getByRole("button", { name: "Edit template" }));

        await fillTemplateForm(user, { name: "초안 이름" });
        await user.click(screen.getByRole("button", { name: "Cancel" }));

        expect(promptTemplateStore.templates[0].name).toBe(roleplay.name);
        screen.getByRole("heading", { name: roleplay.name });
    });
});
