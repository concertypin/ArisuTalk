/**
 * @fileoverview Render helper shared by the `ChatList` test files.
 */
import { render } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import ChatList from "@/features/chat/components/ChatList.svelte";

/**
 * Renders the list for one character.
 * @param characterId - Character whose chats are listed. Defaults to `char-1`.
 * @returns The user to drive the list with.
 */
export function renderChatList(characterId = "char-1") {
    const user = userEvent.setup();
    render(ChatList, { props: { characterId } });
    return user;
}
