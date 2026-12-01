import { test, expect, describe, vi } from "vitest";
import { screen } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import { renderWithAppContext } from "@test/utils/appContext.svelte";
import CharacterSidebarItem from "@/features/character/components/CharacterSidebarItem.svelte";
import { createTestCharacter } from "@test/utils/character";

describe("CharacterSidebarItem Component", () => {
    const mockCharacter = createTestCharacter({ avatarUrl: undefined });

    const mockOnClick = vi.fn<() => void>();

    test("renders character initials when no avatar", () => {
        renderWithAppContext(CharacterSidebarItem, {
            character: mockCharacter,
            active: false,
            onClick: mockOnClick,
        });

        expect(screen.getByText(mockCharacter.name.slice(0, 2))).toBeInTheDocument();
    });

    test("upper-cases the initials of a Latin name", () => {
        renderWithAppContext(CharacterSidebarItem, {
            character: createTestCharacter({ name: "anella", avatarUrl: undefined }),
            active: false,
            onClick: mockOnClick,
        });

        expect(screen.getByText("AN", { exact: true })).toBeInTheDocument();
    });

    test("renders avatar image when avatarUrl is provided", () => {
        const characterWithAvatar = createTestCharacter();

        renderWithAppContext(CharacterSidebarItem, {
            character: characterWithAvatar,
            active: false,
            onClick: mockOnClick,
        });

        const image = screen.getByRole("img", { name: mockCharacter.name });
        expect(image).toBeInTheDocument();
        expect(image).toHaveAttribute("src", characterWithAvatar.avatarUrl);
    });

    test("has correct aria-label", () => {
        renderWithAppContext(CharacterSidebarItem, {
            character: mockCharacter,
            active: false,
            onClick: mockOnClick,
        });

        const button = screen.getByLabelText(mockCharacter.name);
        expect(button).toBeInTheDocument();
    });

    test("calls onClick when clicked", async () => {
        const user = userEvent.setup();
        renderWithAppContext(CharacterSidebarItem, {
            character: mockCharacter,
            active: false,
            onClick: mockOnClick,
        });

        const button = screen.getByLabelText(mockCharacter.name);
        await user.click(button);

        expect(mockOnClick).toHaveBeenCalledOnce();
    });

    test("opens the character settings of an active item instead of calling onClick", async () => {
        const user = userEvent.setup();
        const onClick = vi.fn<() => void>();
        const { appContext } = renderWithAppContext(CharacterSidebarItem, {
            character: mockCharacter,
            active: true,
            onClick,
        });

        await user.click(screen.getByLabelText("Settings"));

        expect(appContext.characterSettingsOpen).toBe(true);
        expect(appContext.editingCharacter?.id).toBe(mockCharacter.id);
        expect(onClick).not.toHaveBeenCalled();
    });

    // The pill's pixel size is Tailwind's concern. This only checks that it follows the `active` prop.
    test.each([true, false])("marks the pill when active is %s", (active) => {
        renderWithAppContext(CharacterSidebarItem, {
            character: mockCharacter,
            active,
            onClick: mockOnClick,
        });

        expect(screen.getByTestId("active-pill")).toHaveAttribute("data-active", String(active));
    });
});
