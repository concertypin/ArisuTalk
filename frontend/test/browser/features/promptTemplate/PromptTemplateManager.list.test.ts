import { describe, it, expect, vi, beforeEach, onTestFinished } from "vitest";
import { render, screen, within } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import type { ComponentProps } from "svelte";
import PromptTemplateManager from "@/features/promptTemplate/components/PromptTemplateManager.svelte";
import { promptTemplateStore } from "@/features/promptTemplate/stores/promptTemplateStore.svelte";
import type { PromptTemplate } from "@/features/promptTemplate";
import { muteLogger } from "@test/utils/logger";
import { createTestPromptTemplateDraft, resetPromptTemplates } from "@test/utils/promptTemplate";

const roleplay = createTestPromptTemplateDraft();
const minimal = createTestPromptTemplateDraft({
    name: "최소",
    description: "",
    prompts: { system: "", generation: "짧게 답하세요." },
});

/** Renders the manager and returns the user to drive it. */
function renderManager(props: ComponentProps<typeof PromptTemplateManager> = {}) {
    const user = userEvent.setup();
    render(PromptTemplateManager, { props });
    return user;
}

beforeEach(async () => {
    await resetPromptTemplates();
});

describe("template list", () => {
    it("shows no list or empty state until the store has loaded", async () => {
        promptTemplateStore.loaded = false;
        onTestFinished(() => {
            promptTemplateStore.loaded = true;
        });
        renderManager();

        expect(screen.queryByText("No saved prompt templates yet.")).not.toBeInTheDocument();

        promptTemplateStore.loaded = true;
        await screen.findByText("No saved prompt templates yet.");
    });

    it("lists each template with its name and description", async () => {
        await resetPromptTemplates(roleplay, minimal);
        renderManager();

        screen.getByRole("heading", { name: roleplay.name });
        screen.getByRole("heading", { name: minimal.name });
        screen.getByText(roleplay.description);
    });

    it("marks which prompts each template defines", async () => {
        await resetPromptTemplates(roleplay, minimal);
        renderManager();

        // One mark per template and prompt, in template order.
        const marks = (kind: string) =>
            screen.getAllByText(new RegExp(`^${kind}: `)).map((mark) => mark.textContent);
        expect(marks("system")).toEqual(["system: ✓", "system: —"]);
        expect(marks("generation")).toEqual(["generation: ✓", "generation: ✓"]);
        expect(marks("lore")).toEqual(["lore: ✓", "lore: —"]);
    });
});

describe("applying", () => {
    it("passes the template's prompts to onApply", async () => {
        await resetPromptTemplates(roleplay, minimal);
        const onApply = vi.fn<(prompts: PromptTemplate["prompts"]) => void>();
        const user = renderManager({ onApply });

        await user.click(screen.getAllByRole("button", { name: "Apply template" })[1]);

        expect(onApply).toHaveBeenCalledExactlyOnceWith(minimal.prompts);
    });
});

describe("deleting", () => {
    it("removes only the chosen template", async () => {
        await resetPromptTemplates(roleplay, minimal);
        const user = renderManager();

        await user.click(screen.getAllByRole("button", { name: "Delete template" })[0]);

        await vi.waitFor(() =>
            expect(screen.queryByRole("heading", { name: roleplay.name })).not.toBeInTheDocument()
        );
        screen.getByRole("heading", { name: minimal.name });
        expect(promptTemplateStore.templates.map((t) => t.name)).toEqual([minimal.name]);
    });

    it("shows the empty state after the last template is deleted", async () => {
        await resetPromptTemplates(roleplay);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Delete template" }));

        await screen.findByText("No saved prompt templates yet.");
    });

    it("keeps the template and logs when deletion fails", async () => {
        await resetPromptTemplates(roleplay);
        const { error } = muteLogger("error");
        const remove = vi
            .spyOn(promptTemplateStore, "delete")
            .mockRejectedValue(new Error("db locked"));
        onTestFinished(() => remove.mockRestore());
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Delete template" }));

        await vi.waitFor(() =>
            expect(error).toHaveBeenCalledWith(
                "Failed to delete prompt template",
                expect.any(Error)
            )
        );
        screen.getByRole("heading", { name: roleplay.name });
    });
});

describe("previewing", () => {
    it("shows the name, description and every prompt of the template", async () => {
        await resetPromptTemplates(roleplay);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Preview" }));

        const dialog = screen.getByRole("dialog", { name: "Preview template" });
        within(dialog).getByText(roleplay.description);
        within(dialog).getByText(roleplay.prompts.system);
        within(dialog).getByText(roleplay.prompts.generation);
        within(dialog).getByText(roleplay.prompts.lore ?? "");
    });

    it("marks missing prompts as empty and leaves out the absent lore and description", async () => {
        await resetPromptTemplates(minimal);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Preview" }));

        const dialog = screen.getByRole("dialog", { name: "Preview template" });
        within(dialog).getByText(minimal.prompts.generation);
        expect(within(dialog).getAllByText("(empty)")).toHaveLength(1);
        expect(within(dialog).queryByText("Description", { exact: true })).not.toBeInTheDocument();
        expect(within(dialog).queryByText("Lore / Author's Note")).not.toBeInTheDocument();
    });

    it("applies the template from the preview and closes it", async () => {
        await resetPromptTemplates(roleplay);
        const onApply = vi.fn<(prompts: PromptTemplate["prompts"]) => void>();
        const user = renderManager({ onApply });
        await user.click(screen.getByRole("button", { name: "Preview" }));

        const preview = screen.getByRole("dialog", { name: "Preview template" });
        await user.click(within(preview).getByRole("button", { name: "Apply Template" }));

        expect(onApply).toHaveBeenCalledExactlyOnceWith(roleplay.prompts);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
