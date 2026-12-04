import { test, expect, describe, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import CharacterAssetsSettings from "@/features/character/components/settingsSubpage/CharacterAssetsSettings.svelte";
import type { Character } from "@arisutalk/character-spec/v0/Character";
import { createTestCharacter } from "@test/utils/character";
import { createTestAsset } from "@test/utils/asset";
import { createMockAssetStorage } from "@test/utils/mock/assetStorage";

// Mock the asset storage resolver
const mockAssetStorage = createMockAssetStorage();

vi.mock("@/features/character/adapters/assetStorage/assetStorageResolver", () => ({
    getAssetStorage: () => mockAssetStorage,
}));

describe("CharacterAssetsSettings Component", () => {
    let mockCharacter: Character;
    let onChangeSpy: Mock<(character: Character | null) => void>;

    beforeEach(() => {
        onChangeSpy = vi.fn(() => {});
        mockCharacter = createTestCharacter();
    });

    function renderAssets() {
        const user = userEvent.setup();
        render(CharacterAssetsSettings, {
            props: {
                context: () => ({
                    getCharacter: () => mockCharacter,
                    onCharacterChange: onChangeSpy,
                }),
            },
        });
        return user;
    }

    test("renders empty state correctly", () => {
        renderAssets();

        screen.getByText("No assets yet.");
    });

    test("renders upload section", () => {
        renderAssets();

        screen.getByLabelText("Upload Asset", { selector: "input" });
        screen.getByRole("button", { name: "Upload Asset" });
    });

    test("shows image assets section when image exists", () => {
        mockCharacter.assets.assets = [createTestAsset()];

        renderAssets();

        screen.getByText("Images");
    });

    test("shows other assets section when non-image exists", () => {
        mockCharacter.assets.assets = [
            createTestAsset({
                name: "script.js",
                mimeType: "application/javascript",
                data: "local://opfs/script.js",
            }),
        ];

        renderAssets();

        screen.getByText("Other Assets (1)");
    });

    test("calls onChange when deleting asset", async () => {
        mockCharacter.assets.assets = [
            createTestAsset({ name: "delete-me.png", data: "local://opfs/delete-me.png" }),
        ];

        const user = renderAssets();

        await user.click(screen.getByRole("button", { name: "Delete asset" }));

        await waitFor(() => {
            expect(onChangeSpy).toHaveBeenCalled();
        });
    });

    test("has draggable elements for reordering", () => {
        mockCharacter.assets.assets = [
            createTestAsset({ id: "asset-4", name: "first.png", data: "local://opfs/first.png" }),
            createTestAsset({ id: "asset-5", name: "second.png", data: "local://opfs/second.png" }),
        ];

        renderAssets();

        // The rows are the only draggable buttons.
        const draggables = screen.getAllByRole("button").filter((button) => button.draggable);
        expect(draggables).toHaveLength(2);
    });
});
