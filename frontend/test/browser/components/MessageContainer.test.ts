import { test, expect, describe, vi } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import MessageContainer from "@/components/chat/MessageContainer.svelte";
import { createTestChat } from "@test/utils/chat";
import { createTestMessage } from "@test/utils/message";

vi.mock("@/features/chat/stores/chatStore.svelte", () => ({
    chatStore: {
        isGenerating: false,
        updateMessage: vi.fn(),
        deleteMessage: vi.fn(),
        regenerateMessage: vi.fn(),
    },
}));

/**
 * Props for a chat with one user message, so the chat has exactly one "Edit message" button.
 * Each call returns new objects, the way reloading the chat list does.
 */
function chatProps(id: string, text: string) {
    return {
        activeChat: createTestChat({ id, title: id }),
        messages: [createTestMessage({ id: `${id}-msg`, chatId: id, text })],
    };
}

describe("MessageContainer", () => {
    test("leaving a chat ends its edit, so coming back shows the message instead of an empty editor", async () => {
        const user = userEvent.setup();
        const { rerender } = render(MessageContainer, chatProps("chat-a", "첫 번째 채팅"));

        await user.click(screen.getByRole("button", { name: "Edit message" }));
        expect(screen.getByRole("textbox")).toBeInTheDocument();

        await rerender(chatProps("chat-b", "두 번째 채팅"));
        await rerender(chatProps("chat-a", "첫 번째 채팅"));

        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.getByText("첫 번째 채팅")).toBeInTheDocument();
    });

    test("reloading the same chat keeps the edit and its draft", async () => {
        const user = userEvent.setup();
        const { rerender } = render(MessageContainer, chatProps("chat-a", "첫 번째 채팅"));

        await user.click(screen.getByRole("button", { name: "Edit message" }));
        await user.type(screen.getByRole("textbox"), " 수정");

        // A reload replaces the chat and message objects but keeps their ids.
        await rerender(chatProps("chat-a", "첫 번째 채팅"));

        expect(screen.getByRole("textbox")).toHaveValue("첫 번째 채팅 수정");
    });
});
