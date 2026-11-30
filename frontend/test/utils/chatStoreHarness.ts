/**
 * @fileoverview Shared harness for the behavior tests of `ChatStore`.
 *
 * Real stores (settings, characters, personas), the real `MockChatProvider` and the real provider
 * classes are used. Only the true boundaries are replaced: storage by an in-memory adapter that
 * honors the adapter contract, the hook worker by a spy on `hookService.process` (in the tests that
 * need it), and the LLM network by the Mock provider or a scripted `ChatProvider`.
 *
 * A test file using this harness must start with `// @vitest-environment jsdom` and call
 * `installChatStoreHooks()` once at the top level. The magic pattern parser is not mocked: it returns
 * early for text without `{|`, so fixtures must not contain patterns or the tests would need a worker.
 */
import { vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { Message } from "@arisutalk/character-spec/v0/Character/Message";
import { ChatStore } from "@/features/chat/stores/chatStore.svelte";
import { characterStore } from "@/features/character/stores/characterStore.svelte";
import { personaStore } from "@/features/persona/stores/personaStore.svelte";
import { settings } from "@/lib/stores/settings.svelte";
import { InMemoryChatAdapter } from "@test/utils/mock/InMemoryChatAdapter";
import { resetSettingsState } from "@test/utils/settings";
import { muteLogger } from "@test/utils/logger";

/**
 * `[role, text]` pairs of messages, for compact assertions.
 * @param messages - Messages to summarize.
 */
export function transcript(messages: Message[]): [string, unknown][] {
    return messages.map((m) => [m.role, m.content.data]);
}

/** Stores created by the current test; the cleanup hook stops their settings watch. */
const liveStores: ChatStore[] = [];

/**
 * Constructs a store that is destroyed after the test, so it stops reacting to settings changes
 * of later tests.
 * @param adapter - Adapter to back the store with.
 */
export function newChatStore(adapter = new InMemoryChatAdapter()): ChatStore {
    const store = new ChatStore(adapter);
    liveStores.push(store);
    return store;
}

/**
 * Creates an initialized store on a fresh in-memory adapter, using a deterministic Mock provider.
 * @param adapter - Adapter to back the store with.
 */
export async function createStore(adapter = new InMemoryChatAdapter()) {
    const store = newChatStore(adapter);
    await store.initPromise;
    await store.setProvider("MOCK", { mockDelay: 0, responses: ["Reply"] });
    return { store, adapter };
}

/**
 * Creates a direct chat for `characterId`, makes it active and returns its id.
 * @param store - Store to create the chat in.
 * @param characterId - Character of the chat.
 * @param title - Title of the chat.
 */
export async function openChat(
    store: ChatStore,
    characterId = "char-1",
    title = "Chat"
): Promise<string> {
    const id = await store.createChat(characterId, title);
    await store.setActiveChat(id);
    return id;
}

/** Registers the setup and cleanup hooks every `ChatStore` behavior test file needs. */
export function installChatStoreHooks(): void {
    beforeAll(async () => {
        settings.isLoaded = true;
        await characterStore.initPromise;
        await personaStore.initPromise;
    });

    beforeEach(() => {
        resetSettingsState();
        characterStore.characters.length = 0;
        personaStore.personas.length = 0;
        personaStore.activePersonaId = null;
        muteLogger("structured");
    });

    afterEach(() => {
        for (const store of liveStores.splice(0)) store["destroy"]();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });
}
