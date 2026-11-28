/**
 * @fileoverview Styling guarantees of the character layout: the welcome screen buttons, the chat header
 * and the hover actions of a chat row. jsdom applies no CSS, so the classes that produce them are pinned.
 */
import { test, expect, vi } from "vitest";
import { screen, within } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import { renderWithAppContext } from "@test/utils/appContext.svelte";
import CharacterLayoutTestWrapper from "@test/browser/wrappers/CharacterLayoutTestWrapper.svelte";
import { characterStore } from "@/features/character/stores/characterStore.svelte";
import { createTestCharacter } from "@test/utils/character";
import { installChatEnvironmentHooks, seedChat } from "@test/utils/chatEnvironment";

// Keep the QuickJS scripting worker out of jsdom; the real parser is covered in test/unit.
vi.mock("@/lib/parsers/magicPatternParser", () => import("@test/utils/mock/magicPatternParser"));

installChatEnvironmentHooks();

test("the welcome screen shows the shortcut buttons with their emphasis classes", () => {
    renderWithAppContext(CharacterLayoutTestWrapper, {});

    screen.getByText("Select a character from the sidebar to start chatting");
    // The sidebar has a persona button of its own, so look inside the main area.
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("button", { name: /Create Character/ })).toHaveClass("btn");
    expect(main.getByRole("button", { name: "Manage Personas" })).toHaveClass("btn-ghost");
    expect(main.getByRole("button", { name: "Create Group Chat" })).toHaveClass("btn-outline");
});

test("a selected character shows the chat header with a settings button and hover actions on its chat", async () => {
    const user = userEvent.setup();
    const character = createTestCharacter();
    await seedChat({ characterId: character.id, title: "첫 대화" });
    characterStore.characters.push(character);
    renderWithAppContext(CharacterLayoutTestWrapper, {});

    await user.click(screen.getByRole("button", { name: character.name }));

    const settingsButton = await screen.findByRole("button", { name: "Character Settings" });
    expect(settingsButton.parentElement).toHaveClass("flex");
    const row = await screen.findByRole("button", { name: /첫 대화/ });
    // The actions stay hidden until the row is hovered.
    for (const name of ["Branch Viewer", "Delete"]) {
        const action = within(row).getByRole("button", { name });
        expect(action.parentElement).toHaveClass("opacity-0", "group-hover:opacity-100");
    }
});
