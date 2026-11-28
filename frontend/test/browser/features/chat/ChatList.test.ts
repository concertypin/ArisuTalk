import { test, expect, describe, vi } from "vitest";
import { render, screen, within } from "@testing-library/svelte";
import { userEvent } from "@testing-library/user-event";
import ChatList from "@/features/chat/components/ChatList.svelte";
import { chatStore } from "@/features/chat/stores/chatStore.svelte";
import {
    expectActiveChat,
    installChatEnvironmentHooks,
    seedChat,
    seedChats,
    seedMessages,
    type SeedChatOptions,
} from "@test/utils/chatEnvironment";

installChatEnvironmentHooks();

/** Renders the list for one character and returns the user to drive it. */
function renderChatList(characterId = "char-1") {
    const user = userEvent.setup();
    render(ChatList, { props: { characterId } });
    return user;
}

describe("ChatList sections", () => {
    test("lists the character's direct chats and hides other characters' chats", async () => {
        await seedChats(
            { title: "알파", characterId: "char-1" },
            { title: "베타", characterId: "char-1" },
            { title: "감마", characterId: "char-2" }
        );

        renderChatList();

        screen.getByRole("button", { name: /^알파/ });
        screen.getByRole("button", { name: /^베타/ });
        expect(screen.queryByText("감마")).not.toBeInTheDocument();
    });

    test("shows group and open chats in their own section, with a head count for groups only", async () => {
        await seedChats(
            { title: "혼자", chatType: "direct" },
            { title: "파티", chatType: "group", participantIds: ["char-2", "char-3"] },
            { title: "빈 그룹", chatType: "group", participantIds: [] },
            { title: "로비", chatType: "open", participantIds: ["char-2"] },
            { title: "다른 파티", chatType: "group", characterId: "char-9" }
        );

        renderChatList();

        screen.getByText("Group / Open");
        // primary character plus the two participants
        within(screen.getByRole("button", { name: /^파티/ })).getByText("3", { exact: true });
        // a group without further participants still counts its primary character
        within(screen.getByRole("button", { name: /^빈 그룹/ })).getByText("1", { exact: true });
        // open chats are not counted
        expect(
            within(screen.getByRole("button", { name: /^로비/ })).queryByText(/^\d+$/)
        ).not.toBeInTheDocument();
        expect(screen.queryByText("다른 파티")).not.toBeInTheDocument();
        screen.getByRole("button", { name: /^혼자/ });
    });

    test("shows an empty direct-chat hint but no empty state when only group chats exist", async () => {
        await seedChat({ title: "파티", chatType: "group", participantIds: ["char-2"] });

        renderChatList();

        screen.getByText("No direct chats yet.");
        expect(screen.queryByText("No chats yet.")).not.toBeInTheDocument();
        screen.getByRole("button", { name: /^파티/ });
    });

    test("shows the empty state with creation shortcuts when the character has no chats", async () => {
        await seedChat({ title: "남의 채팅", characterId: "char-2" });

        renderChatList();

        screen.getByText("No chats yet.");
        screen.getByRole("button", { name: "Create a direct chat" });
        screen.getByRole("button", { name: "start a group chat" });
    });
});

describe("ChatList creating chats", () => {
    test("the plus button creates the next numbered direct chat and opens it", async () => {
        await seedChats({ title: "Chat 1" }, { title: "Chat 2" });
        const user = renderChatList();

        await user.click(screen.getByRole("button", { name: "New Direct Chat" }));

        await screen.findByRole("button", { name: /^Chat 3/ });
        const created = chatStore.chats.find((c) => c.name === "Chat 3");
        expect(created?.characterId).toBe("char-1");
        await expectActiveChat(created?.id ?? null);
    });

    test("the empty-state link creates a direct chat for the character", async () => {
        const user = renderChatList();

        await user.click(screen.getByRole("button", { name: "Create a direct chat" }));

        await screen.findByRole("button", { name: /^Chat 1/ });
        expect(chatStore.chats.map((chat) => chat.name)).toEqual(["Chat 1"]);
        await expectActiveChat(chatStore.chats[0].id);
    });

    test("the empty-state group link starts an empty group chat and opens it", async () => {
        const createChat = vi.spyOn(chatStore, "createChat");
        const user = renderChatList();

        await user.click(screen.getByRole("button", { name: "start a group chat" }));

        await vi.waitFor(() => expect(createChat).toHaveBeenCalledTimes(1));
        expect(createChat).toHaveBeenCalledWith("char-1", "Group 1", "group", []);
        const created = chatStore.chats.find((chat) => chat.name === "Group 1");
        await expectActiveChat(created?.id ?? null);
    });
});

describe("ChatList selection", () => {
    test("clicking a chat makes it active and loads its messages", async () => {
        const [first, second] = await seedChats(
            { title: "첫째", lastMessage: 2000 },
            { title: "둘째", lastMessage: 1000 }
        );
        await seedMessages(second, [{ role: "user", text: "둘째 채팅의 메시지" }]);
        await chatStore.setActiveChat(first);
        const user = renderChatList();

        await user.click(screen.getByRole("button", { name: /^둘째/ }));

        await expectActiveChat(second);
        expect(chatStore.activeMessages.map((m) => m.content.data)).toEqual(["둘째 채팅의 메시지"]);
    });

    test.each<{ label: string; seeds: SeedChatOptions[]; winner: string }>([
        {
            label: "the most recent direct chat",
            seeds: [
                { title: "오래됨", lastMessage: 1000 },
                { title: "최신", lastMessage: 3000 },
                { title: "중간", lastMessage: 2000 },
            ],
            winner: "최신",
        },
        {
            label: "the most recent group chat when there are no direct chats",
            seeds: [
                { title: "오래된 그룹", chatType: "group", lastMessage: 1000 },
                { title: "새 그룹", chatType: "group", lastMessage: 5000 },
                { title: "로비", chatType: "open", lastMessage: 3000 },
            ],
            winner: "새 그룹",
        },
        {
            label: "a direct chat over a more recent group chat",
            seeds: [
                { title: "다이렉트", lastMessage: 1000 },
                { title: "그룹", chatType: "group", lastMessage: 9000 },
            ],
            winner: "다이렉트",
        },
    ])("opens $label when nothing is active", async ({ seeds, winner }) => {
        const ids = await seedChats(...seeds);

        renderChatList();

        await expectActiveChat(ids[seeds.findIndex((seed) => seed.title === winner)]);
    });

    test("clears the active chat when the character has no chats", async () => {
        const foreign = await seedChat({ title: "남의 채팅", characterId: "char-2" });
        await chatStore.setActiveChat(foreign);

        renderChatList();

        await expectActiveChat(null);
    });

    test("keeps the active chat when it already belongs to the character", async () => {
        const [, chosen] = await seedChats(
            { title: "최근", lastMessage: 9000 },
            { title: "선택됨", lastMessage: 1000 }
        );
        await chatStore.setActiveChat(chosen);

        renderChatList();

        const row = await screen.findByRole("button", { name: /^선택됨/ });
        expect(row).toHaveClass("menu-active");
        expect(chatStore.activeChatId).toBe(chosen);
    });

    test("switches to the new character's most recent chat when the character changes", async () => {
        const [a1, , b2] = await seedChats(
            { title: "A1", characterId: "char-a", lastMessage: 1000 },
            { title: "B1", characterId: "char-b", lastMessage: 1000 },
            { title: "B2", characterId: "char-b", lastMessage: 2000 }
        );
        await chatStore.setActiveChat(a1);
        const { rerender } = render(ChatList, { props: { characterId: "char-a" } });
        await screen.findByRole("button", { name: /^A1/ });

        await rerender({ characterId: "char-b" });

        await expectActiveChat(b2);
        await screen.findByRole("button", { name: /^B1/ });
        expect(screen.queryByText("A1")).not.toBeInTheDocument();
    });
});
