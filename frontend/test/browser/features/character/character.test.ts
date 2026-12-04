import { test, expect, describe, beforeEach } from "vitest";
import { screen } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import { renderWithAppContext } from "@test/utils/appContext.svelte";
import CharacterLayoutTestWrapper from "@test/browser/wrappers/CharacterLayoutTestWrapper.svelte";
import { characterStore } from "@/features/character/stores/characterStore.svelte";
import { createTestCharacter } from "@test/utils/character";
import type { Character } from "@arisutalk/character-spec/v0/Character";

describe("Character Sidebar Verification", () => {
    let mockCharacters: Character[];

    beforeEach(async () => {
        // The store loads from storage asynchronously and would overwrite the characters set below.
        await characterStore.initPromise;

        mockCharacters = [createTestCharacter({ avatarUrl: undefined })];

        characterStore.characters = mockCharacters;
    });

    test("Character Sidebar Verification", async () => {
        const user = userEvent.setup();
        renderWithAppContext(CharacterLayoutTestWrapper, {});

        // Check for Add Character button
        const addButton = screen.getByLabelText("Add Character");
        expect(addButton).toBeInTheDocument();

        // Click add
        await user.click(addButton);

        // Check if modal opens
        // jsdom hides a <dialog> without `open`, so this fails if `showModal()` never ran.
        const modalTitle = screen.getByText("New Character");
        expect(modalTitle).toBeVisible();
    });
});
