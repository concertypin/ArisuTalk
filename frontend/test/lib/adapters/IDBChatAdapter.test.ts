import "fake-indexeddb/auto";
import { describe, it, expect, vi, onTestFinished } from "vitest";
import { IDBChatAdapter } from "@/lib/adapters/storage/chat/IDBChatAdapter";
import { createTestChat } from "@test/utils/chat";
import { createTestMessage } from "@test/utils/message";
import { useFreshArisuDb } from "@test/utils/idb";

describe("IDBChatAdapter", () => {
    const adapter = new IDBChatAdapter();
    const db = useFreshArisuDb();

    /** Saves a chat with the given message in it. */
    async function chatWithMessage() {
        const chat = createTestChat();
        await adapter.saveChat(chat);
        await adapter.addMessage(chat.id, createTestMessage({ chatId: chat.id }));
        return chat;
    }

    describe("chat CRUD", () => {
        it("creates a chat and reads it back", async () => {
            const id = await adapter.createChat("char-1", "테스트 채팅");

            const chat = await adapter.getChat(id);

            expect(chat).toMatchObject({ characterId: "char-1", name: "테스트 채팅" });
        });

        it("saves a complete chat and retrieves it", async () => {
            const chat = createTestChat();
            await adapter.saveChat(chat);

            expect(await adapter.getChat(chat.id)).toMatchObject(chat);
        });

        it("deletes a chat together with its messages", async () => {
            const chat = await chatWithMessage();

            await adapter.deleteChat(chat.id);

            expect(await adapter.getChat(chat.id)).toBeUndefined();
            expect(await adapter.getMessages(chat.id)).toEqual([]);
        });

        it("returns undefined for an unknown chat", async () => {
            expect(await adapter.getChat("non-existent")).toBeUndefined();
        });
    });

    describe("messages", () => {
        it("adds and retrieves messages", async () => {
            const chat = await chatWithMessage();

            const messages = await adapter.getMessages(chat.id);

            expect(messages).toHaveLength(1);
            expect(messages[0].content).toEqual(createTestMessage().content);
        });

        it("falls back to the current time for the chat when the message has no timestamp", async () => {
            const chat = createTestChat();
            await adapter.saveChat(chat);
            const before = Date.now();

            await adapter.addMessage(chat.id, createTestMessage({ chatId: chat.id, timestamp: 0 }));

            expect((await adapter.getChat(chat.id))?.updatedAt).toBeGreaterThanOrEqual(before);
            expect(await adapter.getMessages(chat.id)).toHaveLength(1);
        });

        it("moves the chat's last message time to the new message", async () => {
            const chat = createTestChat({ updatedAt: Date.now() - 10_000 });
            await adapter.saveChat(chat);
            const message = createTestMessage({ chatId: chat.id, timestamp: Date.now() });

            await adapter.addMessage(chat.id, message);

            expect((await adapter.getChat(chat.id))?.lastMessage).toBeGreaterThanOrEqual(
                message.timestamp
            );
        });

        it("rejects a message for an unknown chat", async () => {
            await expect(adapter.addMessage("no-such-chat", createTestMessage())).rejects.toThrow();
        });

        it("returns the messages ordered by timestamp", async () => {
            const chat = createTestChat();
            await adapter.saveChat(chat);
            for (const i of [2, 0, 1]) {
                await adapter.addMessage(
                    chat.id,
                    createTestMessage({ id: `msg-${i}`, chatId: chat.id, timestamp: 1000 + i })
                );
            }

            const messages = await adapter.getMessages(chat.id);

            expect(messages.map((m) => m.id)).toEqual(["msg-0", "msg-1", "msg-2"]);
        });

        it("updates a message's content", async () => {
            const chatId = await adapter.createChat("char-1", "Test Chat");
            const message = createTestMessage({ chatId, text: "원래 내용" });
            await adapter.addMessage(chatId, message);

            await adapter.updateMessage(chatId, message.id, { type: "text", data: "바뀐 내용" });

            const messages = await adapter.getMessages(chatId);
            expect(messages).toHaveLength(1);
            expect(messages[0].content.data).toBe("바뀐 내용");
        });

        it("deletes a message", async () => {
            const chat = await chatWithMessage();

            await adapter.deleteMessage(chat.id, createTestMessage().id);

            expect(await adapter.getMessages(chat.id)).toEqual([]);
        });

        it("rejects updating or deleting an unknown message", async () => {
            const chatId = await adapter.createChat("char-1", "Test Chat");

            await expect(
                adapter.updateMessage(chatId, "non-existent", { type: "text", data: "x" })
            ).rejects.toThrow("Message not found");
            await expect(adapter.deleteMessage(chatId, "non-existent")).rejects.toThrow(
                "Message not found"
            );
        });
    });

    describe("queries", () => {
        it("gets the chats of one character", async () => {
            await adapter.createChat("char-1", "Chat 1");
            await adapter.createChat("char-1", "Chat 2");
            await adapter.createChat("char-2", "Chat 3");

            expect(await adapter.getChatsByCharacter("char-1")).toHaveLength(2);
        });

        it("gets every chat", async () => {
            await adapter.createChat("char-1", "Chat 1");
            await adapter.createChat("char-2", "Chat 2");

            expect(await adapter.getAllChats()).toHaveLength(2);
        });

        it("includes group chats where the character only participates", async () => {
            const direct = await adapter.createChat("char-A", "Direct");
            const group = await adapter.createChat("owner", "Group", "group", ["char-A"]);
            await adapter.createChat("owner", "Unrelated", "group", ["char-Z"]);

            const found = await adapter.getChatsByCharacter("char-A");

            expect(found.map((chat) => chat.id).sort()).toEqual([direct, group].sort());
        });

        describe("getChatsByParticipant", () => {
            it("returns only group chats that list the character as a participant", async () => {
                const group = await adapter.createChat("owner", "Group", "group", [
                    "char-A",
                    "char-B",
                ]);
                await adapter.createChat("owner", "Other group", "group", ["char-C"]);
                // A direct chat owned by the character is not a participation entry.
                await adapter.createChat("char-A", "Direct");

                const found = await adapter.getChatsByParticipant("char-A");

                expect(found.map((chat) => chat.id)).toEqual([group]);
                expect(found[0].participantIds).toEqual(["char-A", "char-B"]);
                expect(found[0].chatType).toBe("group");
            });

            it("returns an empty list when no chat includes the participant", async () => {
                await adapter.createChat("char-A", "Direct");

                expect(await adapter.getChatsByParticipant("nobody")).toEqual([]);
            });
        });
    });

    describe("updateChat", () => {
        it("persists the new title, keeps identity fields and refreshes updatedAt", async () => {
            vi.useFakeTimers({ toFake: ["Date"] });
            onTestFinished(() => {
                vi.useRealTimers();
            });
            vi.setSystemTime(1_000);
            const chatId = await adapter.createChat("char-A", "Before");
            vi.setSystemTime(5_000);

            await adapter.updateChat(chatId, { title: "After" });

            expect(await adapter.getChat(chatId)).toMatchObject({
                id: chatId,
                characterId: "char-A",
                title: "After",
                createdAt: 1_000,
                updatedAt: 5_000,
            });
        });

        it("does not remove the chat's messages or touch other chats", async () => {
            const chatId = await adapter.createChat("char-A", "Chat");
            const otherId = await adapter.createChat("char-B", "Other");
            await adapter.addMessage(chatId, createTestMessage({ id: "m1", chatId }));

            await adapter.updateChat(chatId, { title: "Renamed" });

            expect((await adapter.getMessages(chatId)).map((m) => m.id)).toEqual(["m1"]);
            expect((await adapter.getChat(otherId))?.title).toBe("Other");
            expect(await adapter.getAllChats()).toHaveLength(2);
        });
    });

    describe("export and import", () => {
        it("restores the chats and messages of an export after the data was wiped", async () => {
            const chat = await chatWithMessage();
            const stream = await adapter.exportData();
            await db.chats.clear();
            await db.messages.clear();
            expect(await adapter.getAllChats()).toEqual([]);

            await adapter.importData(stream);

            expect((await adapter.getAllChats()).map((c) => c.id)).toEqual([chat.id]);
            expect(await adapter.getMessages(chat.id)).toHaveLength(1);
        });

        it("exports no chats and no messages for an empty database", async () => {
            const stream = await adapter.exportData();

            const exported: unknown = JSON.parse(await new Response(stream).text());

            expect(exported).toMatchObject({ chats: [], messages: [] });
        });

        it("rejects a stream that is not valid JSON", async () => {
            const corrupted = new ReadableStream<Uint8Array>({
                start(controller) {
                    controller.enqueue(new TextEncoder().encode("{ invalid json\n"));
                    controller.close();
                },
            });

            await expect(adapter.importData(corrupted)).rejects.toBeInstanceOf(Error);
        });
    });
});
