/**
 * @fileoverview Helpers shared by the `PromptTemplateManager` test files: rendering, the saved-template
 * setup and the accessible names of the template form.
 */
import { onTestFinished } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import type { ComponentProps } from "svelte";
import PromptTemplateManager from "@/features/promptTemplate/components/PromptTemplateManager.svelte";
import { createTestPromptTemplateDraft, resetPromptTemplates } from "@test/utils/promptTemplate";
import { fillText } from "@test/utils/user";

/** A template with every prompt filled in. Tests only read it. */
export const roleplay = createTestPromptTemplateDraft();

/** Accessible names of the form fields. */
const field = {
    name: "Name",
    description: "Description (optional)",
    system: "Character Description Prompt",
    generation: "Generation / Instruction Prompt",
    lore: "Lore / Author's Note (optional)",
} as const;
export type FieldKey = keyof typeof field;
export const fieldKeys: FieldKey[] = ["name", "description", "system", "generation", "lore"];

/**
 * Makes the given templates the only saved ones, and empties the store again when the test finishes.
 * Every test that reads, counts or saves templates calls it once at its start.
 * @param drafts - Templates to save, in list order. None leaves the store empty.
 */
export async function useTemplates(
    ...drafts: Parameters<typeof resetPromptTemplates>
): Promise<void> {
    await resetPromptTemplates(...drafts);
    onTestFinished(() => resetPromptTemplates());
}

/** Renders the manager and returns the user to drive it. */
export function renderManager(props: ComponentProps<typeof PromptTemplateManager> = {}) {
    const user = userEvent.setup();
    render(PromptTemplateManager, { props });
    return user;
}

/** The text field of the template form with the given key. */
export function formField(key: FieldKey): HTMLElement {
    return screen.getByRole("textbox", { name: field[key] });
}

/** Clicks the button that opens the form for a new template. */
export async function openNewForm(user: UserEvent): Promise<void> {
    await user.click(screen.getByRole("button", { name: "New Template" }));
}

/** Types into the given fields and leaves the others alone. */
export async function fillTemplateForm(
    user: UserEvent,
    values: Partial<Record<FieldKey, string>>
): Promise<void> {
    for (const key of fieldKeys) {
        const value = values[key];
        if (value !== undefined) await fillText(user, formField(key), value);
    }
}
