import { test, expect, describe, vi } from "vitest";
import { render, screen, within } from "@testing-library/svelte";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import ChatList from "@/features/chat/components/ChatList.svelte";
import { chatStore } from "@/features/chat/stores/chatStore.svelte";
import { stubConfirm } from "@test/utils/dialog";
import {
    expectActiveChat,
    installChatEnvironmentHooks,
    seedChat,
    seedChats,
    seedMessages,
} from "@test/utils/chatEnvironment";

installChatEnvironmentHooks();

/** Renders the list for one character and returns the user to drive it. */
function renderChatList(characterId = "char-1") {
    const user = userEvent.setup();
    render(ChatList, { props: { characterId } });
    return user;
}

/** Waits until no element shows `text` any more. */
async function expectGone(text: string): Promise<void> {
    await vi.waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument());
}

/** Clicks the delete control inside the row whose name matches `name`. */
async function deleteChat(user: UserEvent, name: RegExp): Promise<void> {
    const row = screen.getByRole("button", { name });
    await user.click(within(row).getByRole("button", { name: "Delete" }));
}

/** Titles of the chats in the store, in list order. */
function chatNames(): string[] {
    return chatStore.chats.map((chat) => chat.name);
}

describe("ChatList deleting chats", () => {
    test("deleting asks for confirmation and removes the chat once confirmed", async () => {
        const confirm = stubConfirm(true);
        const [keep] = await seedChats(
            { title: "남김", lastMessage: 2000 },
            { title: "삭제", lastMessage: 1000 }
        );
        await chatStore.setActiveChat(keep);
        const user = renderChatList();

        await deleteChat(user, /^삭제/);

        expect(confirm).toHaveBeenCalledWith("Delete this chat?");
        await expectGone("삭제");
        expect(chatNames()).toEqual(["남김"]);
        expect(chatStore.activeChatId).toBe(keep);
    });

    test("declining the confirmation keeps the chat", async () => {
        const confirm = stubConfirm(false);
        await seedChat({ title: "생존자" });
        const user = renderChatList();

        await deleteChat(user, /^생존자/);

        expect(confirm).toHaveBeenCalledOnce();
        screen.getByRole("button", { name: /^생존자/ });
        expect(chatNames()).toEqual(["생존자"]);
    });

    test("deleting the active chat opens the next most recent one", async () => {
        stubConfirm(true);
        const [doomed, fallback] = await seedChats(
            { title: "삭제될 채팅", lastMessage: 3000 },
            { title: "대체 채팅", lastMessage: 2000 },
            { title: "가장 오래된 채팅", lastMessage: 1000 }
        );
        await chatStore.setActiveChat(doomed);
        const user = renderChatList();

        await deleteChat(user, /^삭제될 채팅/);

        await expectActiveChat(fallback);
        await expectGone("삭제될 채팅");
    });

    test("the delete control also works from the keyboard", async () => {
        stubConfirm(true);
        await seedChat({ title: "키보드 채팅" });
        const user = renderChatList();
        const row = screen.getByRole("button", { name: /^키보드 채팅/ });

        within(row).getByRole("button", { name: "Delete" }).focus();
        await user.keyboard("{Enter}");

        await expectGone("키보드 채팅");
        expect(chatNames()).toEqual([]);
    });

    test("deleting a group chat removes it from the group section", async () => {
        stubConfirm(true);
        await seedChats(
            { title: "다이렉트" },
            { title: "삭제될 그룹", chatType: "group", participantIds: ["char-2"] }
        );
        const user = renderChatList();

        await deleteChat(user, /^삭제될 그룹/);

        await expectGone("삭제될 그룹");
        expect(screen.queryByText("Group / Open")).not.toBeInTheDocument();
    });
});

describe("ChatList branch viewer", () => {
    // The modal is a `<dialog>` that a CSS class (not the `open` attribute) shows, which jsdom does not
    // apply, so its contents are looked up as `hidden`.
    const inDialog = { hidden: true } as const;

    /** The viewer's heading, or null while the viewer is closed. */
    function branchViewerHeading(): HTMLElement | null {
        return screen.queryByRole("heading", { name: "Branch Viewer", ...inDialog });
    }

    /** Opens the branch viewer of the chat row whose name matches `name`. */
    async function openBranchViewer(user: UserEvent, name: RegExp): Promise<HTMLElement> {
        const row = screen.getByRole("button", { name });
        await user.click(within(row).getByRole("button", { name: "Branch Viewer" }));
        return screen.findByRole("heading", { name: "Branch Viewer", ...inDialog });
    }

    test.each([
        ["close button", "✕"],
        ["backdrop", "close"],
    ])("opens the viewer of the clicked chat and closes it through the %s", async (_, control) => {
        const chatId = await seedChat({ title: "이야기" });
        await seedMessages(chatId, [{ role: "user", text: "옛날 옛적에" }]);
        const user = renderChatList();

        await openBranchViewer(user, /^이야기/);
        screen.getByText("옛날 옛적에");
        await user.click(screen.getByRole("button", { name: control, ...inDialog }));

        expect(branchViewerHeading()).not.toBeInTheDocument();
    });

    test("clicks inside the viewer do not close it", async () => {
        await seedChat({ title: "이야기" });
        const user = renderChatList();
        const heading = await openBranchViewer(user, /^이야기/);

        await user.click(heading);

        expect(heading).toBeInTheDocument();
    });

    // The group section renders its own rows, so it has its own viewer button to wire up.
    test("opens the viewer from a group chat row", async () => {
        await seedChat({ title: "다이렉트" });
        const group = await seedChat({
            title: "파티",
            chatType: "group",
            participantIds: ["char-2"],
        });
        await seedMessages(group, [{ role: "assistant", text: "파티에 오신 것을 환영합니다" }]);
        const user = renderChatList();

        await openBranchViewer(user, /^파티/);

        screen.getByText("파티에 오신 것을 환영합니다");
    });

    test("navigating to a branch from the viewer closes the viewer", async () => {
        const rootId = await seedChat({ title: "루트", lastMessage: 3000 });
        const branchId = await seedChat({
            title: "가지",
            lastMessage: 1000,
            branchRootId: rootId,
        });
        await chatStore.setActiveChat(rootId);
        const user = renderChatList();
        const viewer = await openBranchViewer(user, /^루트/);

        // The list row and the viewer's branch entry share the name; the viewer comes last in the DOM.
        const entries = screen.getAllByRole("button", { name: /가지/, ...inDialog });
        await user.click(entries[entries.length - 1]);

        await expectActiveChat(branchId);
        expect(viewer).not.toBeInTheDocument();
    });
});
