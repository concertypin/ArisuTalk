import { describe, it, expect, vi, beforeEach, onTestFinished } from "vitest";
import { render, screen, within } from "@testing-library/svelte";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import type { ComponentProps } from "svelte";
import PromptTemplateManager from "@/features/promptTemplate/components/PromptTemplateManager.svelte";
import { promptTemplateStore } from "@/features/promptTemplate/stores/promptTemplateStore.svelte";
import { estimateTokens } from "@/lib/utils/tokenCounter";
import { muteLogger } from "@test/utils/logger";
import { createTestPromptTemplateDraft, resetPromptTemplates } from "@test/utils/promptTemplate";
import { fillText } from "@test/utils/user";

const roleplay = createTestPromptTemplateDraft();
const minimal = createTestPromptTemplateDraft({ name: "최소" });

/** Accessible names of the form fields. */
const field = {
    name: "Name",
    description: "Description (optional)",
    system: "Character Description Prompt",
    generation: "Generation / Instruction Prompt",
    lore: "Lore / Author's Note (optional)",
} as const;
type FieldKey = keyof typeof field;
const fieldKeys: FieldKey[] = ["name", "description", "system", "generation", "lore"];

function formField(key: FieldKey): HTMLElement {
    return screen.getByRole("textbox", { name: field[key] });
}

/** Renders the manager and returns the user to drive it. */
function renderManager(props: ComponentProps<typeof PromptTemplateManager> = {}) {
    const user = userEvent.setup();
    render(PromptTemplateManager, { props });
    return user;
}

async function openNewForm(user: UserEvent): Promise<void> {
    await user.click(screen.getByRole("button", { name: "New Template" }));
}

/** Types into the given fields and leaves the others alone. */
async function fillTemplateForm(
    user: UserEvent,
    values: Partial<Record<FieldKey, string>>
): Promise<void> {
    for (const key of fieldKeys) {
        const value = values[key];
        if (value !== undefined) await fillText(user, formField(key), value);
    }
}

async function expectFormClosed(): Promise<void> {
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

beforeEach(async () => {
    await resetPromptTemplates();
});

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
        const user = renderManager({ currentPrompts: { system: "", generation: "" } });
        await openNewForm(user);
        await fillTemplateForm(user, { name: "첫째" });
        await user.click(screen.getByRole("button", { name: finish }));
        await expectFormClosed();

        await openNewForm(user);

        expect(formField("name")).toHaveValue("");
    });

    it("keeps the form open and logs when saving fails", async () => {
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
    it("opens the form filled with the template and a save-changes button", async () => {
        await resetPromptTemplates(roleplay);
        const user = renderManager();

        await user.click(screen.getByRole("button", { name: "Edit template" }));

        screen.getByRole("dialog", { name: "Edit template" });
        const expected: [FieldKey, string | undefined][] = [
            ["name", roleplay.name],
            ["description", roleplay.description],
            ["system", roleplay.prompts.system],
            ["generation", roleplay.prompts.generation],
            ["lore", roleplay.prompts.lore],
        ];
        for (const [key, value] of expected) expect(formField(key)).toHaveValue(value ?? "");
        expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    });

    it("updates the existing template instead of adding a new one", async () => {
        await resetPromptTemplates(roleplay, minimal);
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
        await resetPromptTemplates(roleplay);
        const user = renderManager();
        await user.click(screen.getByRole("button", { name: "Edit template" }));

        await fillTemplateForm(user, { name: "초안 이름" });
        await user.click(screen.getByRole("button", { name: "Cancel" }));

        expect(promptTemplateStore.templates[0].name).toBe(roleplay.name);
        screen.getByRole("heading", { name: roleplay.name });
    });
});

/** The two modal dialogs of the manager and how a user gets to and out of each. */
const dialogs = [
    {
        kind: "form",
        dialogName: "New template",
        open: async (user: UserEvent) => {
            await openNewForm(user);
            await fillTemplateForm(user, { name: "저장 안 함" });
        },
        closeButtons: ["Close", "Cancel"],
    },
    {
        kind: "preview",
        dialogName: "Preview template",
        open: async (user: UserEvent) => {
            await user.click(screen.getByRole("button", { name: "Preview" }));
        },
        closeButtons: ["Close preview", "Close"],
    },
];

describe.each(dialogs)("dismissing the $kind dialog", ({ dialogName, open, closeButtons }) => {
    /** Renders the manager with one stored template and opens the dialog. */
    async function openDialog(): Promise<UserEvent> {
        await resetPromptTemplates(roleplay);
        const user = renderManager();
        await open(user);
        return user;
    }

    /** Leaves the stored templates as they were: dismissing must not save the form. */
    function expectStoreUntouched(): void {
        expect(promptTemplateStore.templates.map((template) => template.name)).toEqual([
            roleplay.name,
        ]);
    }

    it.each(closeButtons)("closes with the %s button", async (name) => {
        const user = await openDialog();

        await user.click(screen.getByRole("button", { name }));

        expect(screen.queryByRole("dialog", { name: dialogName })).not.toBeInTheDocument();
        expectStoreUntouched();
    });

    it("closes when Escape is pressed inside the dialog", async () => {
        const user = await openDialog();

        // Focus moves into the dialog by clicking its heading; the key handler sits on the dialog itself.
        await user.click(within(screen.getByRole("dialog")).getByRole("heading"));
        await user.keyboard("{Escape}");

        expect(screen.queryByRole("dialog", { name: dialogName })).not.toBeInTheDocument();
        expectStoreUntouched();
    });

    it("closes when the backdrop is clicked but not when the dialog itself is", async () => {
        const user = await openDialog();

        await user.click(within(screen.getByRole("dialog")).getByRole("heading"));
        screen.getByRole("dialog", { name: dialogName });

        await user.click(screen.getByRole("presentation"));

        expect(screen.queryByRole("dialog", { name: dialogName })).not.toBeInTheDocument();
        expectStoreUntouched();
    });
});
