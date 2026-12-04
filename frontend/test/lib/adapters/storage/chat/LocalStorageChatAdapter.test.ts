// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { LocalStorageChatAdapter } from "@/lib/adapters/storage/chat/LocalStorageChatAdapter";
import { createTestChat } from "@test/utils/chat";
import { createTestMessage } from "@test/utils/message";
import { createFailingStorage, stubLocalStorage } from "@test/utils/globals";
import { captureLogs, type CapturedLogs } from "@test/utils/logger";

describe("LocalStorageChatAdapter", () => {
    let adapter: LocalStorageChatAdapter;

    beforeEach(() => {
        localStorage.clear();
        adapter = new LocalStorageChatAdapter();
        vi.clearAllMocks();
    });

    it("should create and retrieve a chat", async () => {
        const charId = "char-1";
        const chatId = await adapter.createChat(charId, "Test Chat");

        expect(chatId).toBeDefined();

        const chat = await adapter.getChat(chatId);
        expect(chat).toBeDefined();
        expect(chat?.characterId).toBe(charId);
        expect(chat?.title).toBe("Test Chat");
    });

    it("should list chats by character", async () => {
        const char1 = "char-1";
        const char2 = "char-2";

        await adapter.createChat(char1, "Chat 1");
        await adapter.createChat(char1, "Chat 2");
        await adapter.createChat(char2, "Chat 3");

        const chats1 = await adapter.getChatsByCharacter(char1);
        expect(chats1).toHaveLength(2);

        const chats2 = await adapter.getChatsByCharacter(char2);
        expect(chats2).toHaveLength(1);
    });

    it("should add and retrieve messages", async () => {
        const chatId = await adapter.createChat("char-1");
        const message = createTestMessage({ id: "msg-1", chatId, text: "Hello" });

        await adapter.addMessage(chatId, message);

        const messages = await adapter.getMessages(chatId);
        expect(messages).toHaveLength(1);
        expect(messages[0].content.data).toBe("Hello");
    });

    it("should delete chat and its messages", async () => {
        const chatId = await adapter.createChat("char-1");
        const message = createTestMessage({ id: "msg-1", chatId, text: "Hello" });
        await adapter.addMessage(chatId, message);

        await adapter.deleteChat(chatId);

        const chat = await adapter.getChat(chatId);
        expect(chat).toBeUndefined();

        const messages = await adapter.getMessages(chatId);
        expect(messages).toHaveLength(0);
    });

    it("should return undefined for non-existent chat", async () => {
        const chat = await adapter.getChat("non-existent");
        expect(chat).toBeUndefined();
    });

    it("should save a new chat and update an existing one", async () => {
        const chatId = await adapter.createChat("char-1", "Original");
        const chat = await adapter.getChat(chatId);
        expect(chat?.name).toBe("Original");

        // Update existing chat
        await adapter.saveChat({ ...chat!, name: "Updated" });
        const updated = await adapter.getChat(chatId);
        expect(updated?.name).toBe("Updated");

        // Save a full chat object (new chat path)
        const newChat = createTestChat({
            id: "new-chat-id",
            characterId: "char-2",
            title: "Direct Save",
        });
        await adapter.saveChat(newChat);
        const saved = await adapter.getChat("new-chat-id");
        expect(saved?.name).toBe("Direct Save");
    });

    it("should return all chats", async () => {
        const allChats = await adapter.getAllChats();
        expect(allChats).toEqual([]);

        await adapter.createChat("char-1", "Chat A");
        await adapter.createChat("char-2", "Chat B");

        const chats = await adapter.getAllChats();
        expect(chats).toHaveLength(2);
    });

    it("should do nothing when adding message to non-existent chat", async () => {
        const message = createTestMessage({
            id: "orphan-msg",
            chatId: "no-such-chat",
            text: "Orphan",
        });
        await adapter.addMessage("no-such-chat", message);

        const messages = await adapter.getMessages("no-such-chat");
        expect(messages).toHaveLength(0);
    });

    it("should throw when updating non-existent message", async () => {
        await expect(
            adapter.updateMessage("chat-1", "no-such-msg", {
                type: "text",
                data: "Updated",
            })
        ).rejects.toThrow("Message not found: no-such-msg");
    });

    it("should throw when deleting non-existent message", async () => {
        await expect(adapter.deleteMessage("chat-1", "no-such-msg")).rejects.toThrow(
            "Message not found: no-such-msg"
        );
    });

    it("should throw when importing corrupt data", async () => {
        const corruptStream = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(new TextEncoder().encode("not valid json"));
                controller.close();
            },
        });
        await expect(adapter.importData(corruptStream)).rejects.toThrow("Invalid data format");
    });

    it("should handle import with empty chats and messages", async () => {
        const emptyData = JSON.stringify({ chats: [], messages: [] });
        const stream = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(new TextEncoder().encode(emptyData));
                controller.close();
            },
        });
        await adapter.importData(stream);

        const chats = await adapter.getAllChats();
        expect(chats).toHaveLength(0);
    });

    it("should handle import with invalid structure (non-object)", async () => {
        // When data.root is not a Record, importData should return early (no-op)
        const invalidData = JSON.stringify("just a string");
        const stream = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(new TextEncoder().encode(invalidData));
                controller.close();
            },
        });
        await adapter.importData(stream);

        const chats = await adapter.getAllChats();
        expect(chats).toHaveLength(0);
    });

    it("should export and import data", async () => {
        const charId = "char-export";
        const chatId = await adapter.createChat(charId, "Export Chat");

        const message = createTestMessage({ id: "msg-export", chatId, text: "Export Me" });
        await adapter.addMessage(chatId, message);

        const stream = await adapter.exportData();
        const reader = stream.getReader();
        const chunks: Uint8Array[] = [];

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
        }

        // Concatenate all chunks into single Uint8Array
        const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
        const uint8Array = new Uint8Array(totalLength);
        let offset = 0;
        for (const chunk of chunks) {
            uint8Array.set(chunk, offset);
            offset += chunk.length;
        }

        // Create new adapter instance (simulating another session or device)
        const newAdapter = new LocalStorageChatAdapter();
        // Clear storage to ensure import works
        localStorage.clear();

        const importStream = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(uint8Array);
                controller.close();
            },
        });

        await newAdapter.importData(importStream);

        const importedChats = await newAdapter.getAllChats();
        expect(importedChats).toHaveLength(1);
        expect(importedChats[0].id).toBe(chatId);

        const importedMessages = await newAdapter.getMessages(chatId);
        expect(importedMessages).toHaveLength(1);
        expect(importedMessages[0].content.data).toBe("Export Me");
    });
});

const CHATS_KEY = "arisutalk_chats_v1";
const MESSAGES_KEY = "arisutalk_messages_v1";

function streamOf(text: string): ReadableStream<Uint8Array> {
    return new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(new TextEncoder().encode(text));
            controller.close();
        },
    });
}

describe("LocalStorageChatAdapter edge cases", () => {
    let adapter: LocalStorageChatAdapter;
    let logs: CapturedLogs;

    beforeEach(() => {
        localStorage.clear();
        adapter = new LocalStorageChatAdapter();
        logs = captureLogs();
    });

    describe("getChatsByParticipant", () => {
        it("returns chats owned by the character and group chats listing it as participant", async () => {
            await adapter.saveChat(createTestChat({ id: "own", characterId: "char-A" }));
            await adapter.saveChat(
                createTestChat({
                    id: "group",
                    characterId: "char-B",
                    participantIds: ["char-A", "x"],
                })
            );
            await adapter.saveChat(
                createTestChat({ id: "other", characterId: "char-B", participantIds: ["char-C"] })
            );
            await adapter.saveChat(createTestChat({ id: "noParticipants", characterId: "char-B" }));

            const found = await adapter.getChatsByParticipant("char-A");

            expect(found.map((chat) => chat.id).sort()).toEqual(["group", "own"]);
        });

        it("returns an empty list when nothing matches", async () => {
            await adapter.saveChat(createTestChat({ id: "c1", characterId: "char-B" }));

            expect(await adapter.getChatsByParticipant("nobody")).toEqual([]);
        });
    });

    describe("updateChat", () => {
        it("merges the updates into the stored chat and keeps the other fields", async () => {
            await adapter.saveChat(createTestChat({ id: "c1", name: "Old", title: "Old title" }));
            await adapter.saveChat(createTestChat({ id: "c2", name: "Untouched" }));

            await adapter.updateChat("c1", { name: "New" });

            expect(await adapter.getChat("c1")).toMatchObject({
                id: "c1",
                name: "New",
                title: "Old title",
            });
            expect((await adapter.getChat("c2"))?.name).toBe("Untouched");
            expect(await adapter.getAllChats()).toHaveLength(2);
        });

        it("throws for an unknown chat id and does not create it", async () => {
            await expect(adapter.updateChat("ghost", { name: "x" })).rejects.toThrow(
                "Chat not found: ghost"
            );
            expect(await adapter.getChat("ghost")).toBeUndefined();
        });
    });

    describe("message updates", () => {
        it("updateMessage replaces the content and refreshes the timestamp of only that message", async () => {
            const chatId = await adapter.createChat("char-1");
            await adapter.addMessage(
                chatId,
                createTestMessage({ id: "m1", text: "first", chatId, timestamp: 1 })
            );
            await adapter.addMessage(
                chatId,
                createTestMessage({ id: "m2", text: "second", chatId, timestamp: 2 })
            );

            await adapter.updateMessage(chatId, "m1", { type: "text", data: "edited" });

            const messages = await adapter.getMessages(chatId);
            const m1 = messages.find((m) => m.id === "m1");
            const m2 = messages.find((m) => m.id === "m2");
            expect(m1?.content.data).toBe("edited");
            expect(m1?.timestamp).toBeGreaterThan(2);
            expect(m2?.content.data).toBe("second");
            expect(m2?.timestamp).toBe(2);
        });

        it("updateMessage does not touch a message with the same id in another chat", async () => {
            const chatA = await adapter.createChat("char-1");
            const chatB = await adapter.createChat("char-1");
            await adapter.addMessage(
                chatA,
                createTestMessage({ id: "same", text: "A", chatId: chatA })
            );
            await adapter.addMessage(
                chatB,
                createTestMessage({ id: "same", text: "B", chatId: chatB })
            );

            await adapter.updateMessage(chatB, "same", { type: "text", data: "B edited" });

            expect((await adapter.getMessages(chatA))[0].content.data).toBe("A");
            expect((await adapter.getMessages(chatB))[0].content.data).toBe("B edited");
        });

        it("deleteMessage removes only the targeted message", async () => {
            const chatId = await adapter.createChat("char-1");
            await adapter.addMessage(chatId, createTestMessage({ id: "m1", text: "one", chatId }));
            await adapter.addMessage(chatId, createTestMessage({ id: "m2", text: "two", chatId }));

            await adapter.deleteMessage(chatId, "m1");

            const remaining = await adapter.getMessages(chatId);
            expect(remaining.map((m) => m.id)).toEqual(["m2"]);
        });

        it("deleteMessage throws when the message belongs to another chat", async () => {
            const chatA = await adapter.createChat("char-1");
            await adapter.addMessage(
                chatA,
                createTestMessage({ id: "m1", text: "one", chatId: chatA })
            );

            await expect(adapter.deleteMessage("other-chat", "m1")).rejects.toThrow(
                "Message not found: m1"
            );
            expect(await adapter.getMessages(chatA)).toHaveLength(1);
        });
    });

    describe("addMessage", () => {
        it("stores the message under the target chat and bumps that chat's lastMessage", async () => {
            const chatId = await adapter.createChat("char-1");
            await adapter.saveChat(
                createTestChat({ id: chatId, characterId: "char-1", lastMessage: 5, updatedAt: 5 })
            );

            await adapter.addMessage(
                chatId,
                createTestMessage({ id: "m1", text: "hi", chatId: "wrong-chat" })
            );

            const [stored] = await adapter.getMessages(chatId);
            expect(stored.id).toBe("m1");
            expect(stored.chatId).toBe(chatId);
            expect(await adapter.getMessages("wrong-chat")).toEqual([]);
            const chat = await adapter.getChat(chatId);
            expect(chat?.lastMessage).toBeGreaterThan(5);
            expect(chat?.updatedAt).toBeGreaterThan(5);
        });
    });

    describe("corrupted or invalid stored data", () => {
        it("treats unparseable chat JSON as empty and logs the parse failure", async () => {
            localStorage.setItem(CHATS_KEY, "{ not json");

            expect(await adapter.getAllChats()).toEqual([]);
            expect(logs.messages("error")).toContain("Failed to parse stored data");
        });

        it("treats a non-array chat payload as empty", async () => {
            localStorage.setItem(CHATS_KEY, JSON.stringify({ id: "c1" }));

            expect(await adapter.getAllChats()).toEqual([]);
        });

        it("drops entries that are not valid chats and keeps valid ones", async () => {
            const valid = createTestChat({ id: "ok" });
            localStorage.setItem(
                CHATS_KEY,
                JSON.stringify([valid, null, 42, { id: "no-name", characterId: "c" }])
            );

            expect(await adapter.getAllChats()).toEqual([valid]);
        });

        it("drops stored messages whose content is malformed", async () => {
            const good = createTestMessage({ id: "good", text: "hello", chatId: "c1" });
            localStorage.setItem(
                MESSAGES_KEY,
                JSON.stringify([
                    good,
                    { id: "m", chatId: "c1", role: "user" },
                    { id: "m2", chatId: "c1", role: "user", content: { type: "text" } },
                ])
            );

            expect(await adapter.getMessages("c1")).toEqual([good]);
        });

        it.each([
            [
                "chats",
                (target: LocalStorageChatAdapter) => target.getAllChats(),
                "Failed to load chats",
            ],
            [
                "messages",
                (target: LocalStorageChatAdapter) => target.getMessages("c1"),
                "Failed to load messages",
            ],
        ])(
            "returns no %s and logs when reading localStorage itself fails",
            async (_kind, read, logged) => {
                createFailingStorage("getItem");

                expect(await read(adapter)).toEqual([]);
                expect(logs.messages("error")).toContain(logged);
            }
        );
    });

    describe("storage write failures", () => {
        it("logs instead of throwing when chats cannot be saved, and nothing is persisted", async () => {
            const storage = createFailingStorage("setItem", new Error("QuotaExceededError"));

            await expect(adapter.saveChat(createTestChat({ id: "c1" }))).resolves.toBeUndefined();

            expect(logs.messages("error")).toContain("Failed to save chats");
            expect(storage.getItem(CHATS_KEY)).toBeNull();
        });

        it("logs instead of throwing when messages cannot be saved", async () => {
            const storage = stubLocalStorage();
            const chatId = await adapter.createChat("char-1");
            vi.mocked(storage.setItem).mockImplementation(() => {
                throw new Error("QuotaExceededError");
            });

            await expect(
                adapter.addMessage(chatId, createTestMessage({ id: "m1", text: "lost", chatId }))
            ).resolves.toBeUndefined();

            expect(logs.messages("error")).toContain("Failed to save messages");
            expect(storage.getItem(MESSAGES_KEY)).toBeNull();
        });
    });

    describe("importData", () => {
        it("replaces stored chats and messages with the valid imported entries only", async () => {
            await adapter.saveChat(createTestChat({ id: "old" }));
            const chat = createTestChat({ id: "new" });
            const message = createTestMessage({ id: "m1", text: "imported", chatId: "new" });
            const payload = JSON.stringify({
                chats: [chat, { id: "broken" }],
                messages: [message, { id: "broken-message" }],
            });

            await adapter.importData(streamOf(payload));

            // Read the raw value: the getters filter again, so they would hide an unfiltered import.
            expect(JSON.parse(localStorage.getItem(CHATS_KEY) ?? "null")).toEqual([chat]);
            expect(JSON.parse(localStorage.getItem(MESSAGES_KEY) ?? "null")).toEqual([message]);
            expect(await adapter.getAllChats()).toEqual([chat]);
            expect(await adapter.getMessages("new")).toEqual([message]);
        });

        it("leaves existing data untouched when the payload has no usable chats or messages", async () => {
            await adapter.saveChat(createTestChat({ id: "keep" }));

            await adapter.importData(streamOf(JSON.stringify({ chats: "nope", messages: 7 })));

            expect((await adapter.getAllChats()).map((c) => c.id)).toEqual(["keep"]);
        });
    });

    describe("exportData", () => {
        it("serializes stored chats and messages as JSON", async () => {
            const chatId = await adapter.createChat("char-1", "Exported");
            await adapter.addMessage(
                chatId,
                createTestMessage({ id: "m1", text: "payload", chatId })
            );

            const text = await new Response(await adapter.exportData()).text();
            const parsed: unknown = JSON.parse(text);

            expect(parsed).toMatchObject({
                chats: [{ id: chatId, title: "Exported" }],
                messages: [{ id: "m1", chatId, content: { data: "payload" } }],
            });
        });
    });
});
