import { describe, it, expect } from "vitest";
import { screen, within } from "@testing-library/svelte";
import type { UserEvent } from "@testing-library/user-event";
import { promptTemplateStore } from "@/features/promptTemplate/stores/promptTemplateStore.svelte";
import {
    fillTemplateForm,
    openNewForm,
    renderManager,
    roleplay,
    useTemplates,
} from "@test/utils/promptTemplateManager";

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
        await useTemplates(roleplay);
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
