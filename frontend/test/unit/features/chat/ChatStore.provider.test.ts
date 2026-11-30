// @vitest-environment jsdom
/**
 * @fileoverview Provider selection and initialization of `ChatStore`: which LLM config becomes the provider, and how loading chats and waiting for settings behave.
 */
import { describe, it, expect, vi } from "vitest";
import { tick } from "svelte";
import { HumanMessage } from "@langchain/core/messages";
import { settings } from "@/lib/stores/settings.svelte";
import { MockChatProvider } from "@/lib/providers/chat/MockChatProvider";
import { GeminiChatProvider } from "@/lib/providers/chat/GeminiChatProvider";
import { OpenAIChatProvider } from "@/lib/providers/chat/OpenAIChatProvider";
import { AnthropicChatProvider } from "@/lib/providers/chat/AnthropicChatProvider";
import { OpenRouterChatProvider } from "@/lib/providers/chat/OpenRouterChatProvider";
import { GrokChatProvider } from "@/lib/providers/chat/GrokChatProvider";
import { InMemoryChatAdapter } from "@test/utils/mock/InMemoryChatAdapter";
import {
    createStore,
    installChatStoreHooks,
    newChatStore,
    transcript,
} from "@test/utils/chatStoreHarness";
import { createTestLLMConfig } from "@test/utils/settings";
import { muteLogger } from "@test/utils/logger";

installChatStoreHooks();

describe("provider selection", () => {
    it("falls back to the Mock provider with a configure hint when no LLM config exists", async () => {
        const store = newChatStore();
        await store.initPromise;

        const provider = store["activeProvider"];
        expect(provider).toBeInstanceOf(MockChatProvider);
        expect(store.activeConfigId).toBeNull();
        await expect(provider?.generate([new HumanMessage("hi")])).resolves.toBe(
            "Please configure an LLM in Settings → LLM Configuration."
        );
    });

    it("replies with the configure hint when a message is sent without an LLM config", async () => {
        // The fallback streams at 50 ms per character; skip the wait and keep the rest of the real path.
        const connect = MockChatProvider.factory.connect;
        vi.spyOn(MockChatProvider.factory, "connect").mockImplementation((providerSettings) =>
            connect({ ...providerSettings, mockDelay: 0 })
        );
        const store = newChatStore();
        await store.initPromise;
        await store.setActiveChat(await store.createChat("char-1"));

        await store.sendMessage("Hello");

        expect(transcript(store.activeMessages)).toEqual([
            ["user", "Hello"],
            ["assistant", "Please configure an LLM in Settings → LLM Configuration."],
        ]);
        expect(store.isGenerating).toBe(false);
    });

    it("uses the config selected by activeLLMConfigId", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "anthropic-1", provider: "Anthropic" }),
            createTestLLMConfig({ id: "gemini-1", provider: "Gemini" }),
        ];
        settings.value.activeLLMConfigId = "gemini-1";

        const store = newChatStore();
        await store.initPromise;

        expect(store["activeProvider"]).toBeInstanceOf(GeminiChatProvider);
        expect(store.activeConfigId).toBe("gemini-1");
    });

    it("skips a disabled active config and uses the first enabled one", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "off", provider: "Gemini", enabled: false }),
            createTestLLMConfig({ id: "on", provider: "Anthropic" }),
        ];
        settings.value.activeLLMConfigId = "off";

        const store = newChatStore();
        await store.initPromise;

        expect(store["activeProvider"]).toBeInstanceOf(AnthropicChatProvider);
        expect(store.activeConfigId).toBe("on");
    });

    it("uses the first enabled config when the active id matches no config", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "a", provider: "Grok" }),
            createTestLLMConfig({ id: "b", provider: "Anthropic" }),
        ];
        settings.value.activeLLMConfigId = "deleted-config";

        const store = newChatStore();
        await store.initPromise;

        expect(store["activeProvider"]).toBeInstanceOf(GrokChatProvider);
        expect(store.activeConfigId).toBe("a");
    });

    it("falls back to the Mock provider when every config is disabled", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "off", provider: "Gemini", enabled: false }),
        ];

        const store = newChatStore();
        await store.initPromise;

        expect(store["activeProvider"]).toBeInstanceOf(MockChatProvider);
    });

    it("forgets the active config id when the active config is disabled later", async () => {
        settings.value.llmConfigs = [createTestLLMConfig({ id: "on", provider: "Anthropic" })];
        settings.value.activeLLMConfigId = "on";
        const store = newChatStore();
        await store.initPromise;
        expect(store.activeConfigId).toBe("on");

        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "on", provider: "Anthropic", enabled: false }),
        ];

        await vi.waitFor(() => expect(store["activeProvider"]).toBeInstanceOf(MockChatProvider));
        expect(store.activeConfigId).toBeNull();
    });

    it.each([
        ["Gemini", GeminiChatProvider],
        ["Anthropic", AnthropicChatProvider],
        ["OpenAI", OpenAIChatProvider],
        ["OpenAI-compatible", OpenAIChatProvider],
        ["OpenRouter", OpenRouterChatProvider],
        ["Grok", GrokChatProvider],
        ["Mock", MockChatProvider],
    ] as const)(
        "applyConfig maps a %s config to its provider class",
        async (name, providerClass) => {
            const { store } = await createStore();
            const config = createTestLLMConfig({
                id: `cfg-${name}`,
                provider: name,
            });

            await store.applyConfig(config);

            expect(store["activeProvider"]).toBeInstanceOf(providerClass);
            expect(store.activeConfigId).toBe(config.id);
        }
    );

    it("disconnects the previous provider when switching providers", async () => {
        const { store } = await createStore();
        const previous = store["activeProvider"];
        expect(previous).not.toBeNull();
        const disconnect = vi.spyOn(previous!, "disconnect");

        await store.setProvider("MOCK", { responses: ["next"] });

        expect(disconnect).toHaveBeenCalledOnce();
        expect(store["activeProvider"]).not.toBe(previous);
    });

    it("refreshProvider reloads the provider from the current configs on demand", async () => {
        const { store } = await createStore();
        const reload = vi.spyOn(store, "loadProviderFromSettings");
        // While settings are not loaded the automatic reload is paused, so only the explicit call can switch.
        settings.isLoaded = false;
        settings.value.llmConfigs = [createTestLLMConfig({ id: "late", provider: "Anthropic" })];
        await tick();
        expect(reload).not.toHaveBeenCalled();
        expect(store["activeProvider"]).toBeInstanceOf(MockChatProvider);

        await store.refreshProvider();

        expect(reload).toHaveBeenCalledOnce();
        expect(store["activeProvider"]).toBeInstanceOf(AnthropicChatProvider);
        expect(store.activeConfigId).toBe("late");
    });

    it("reloads the provider on its own when the active config setting changes", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "one", provider: "Anthropic" }),
            createTestLLMConfig({ id: "two", provider: "Grok" }),
        ];
        settings.value.activeLLMConfigId = "one";
        const store = newChatStore();
        await store.initPromise;
        expect(store.activeConfigId).toBe("one");

        settings.value.activeLLMConfigId = "two";

        await vi.waitFor(() => expect(store.activeConfigId).toBe("two"));
        expect(store["activeProvider"]).toBeInstanceOf(GrokChatProvider);
    });

    it("stops following settings changes once destroyed", async () => {
        settings.value.llmConfigs = [
            createTestLLMConfig({ id: "one", provider: "Anthropic" }),
            createTestLLMConfig({ id: "two", provider: "Grok" }),
        ];
        settings.value.activeLLMConfigId = "one";
        const store = newChatStore();
        await store.initPromise;
        const reload = vi.spyOn(store, "loadProviderFromSettings");

        store["destroy"]();
        settings.value.activeLLMConfigId = "two";
        await tick();

        expect(reload).not.toHaveBeenCalled();
        expect(store.activeConfigId).toBe("one");
    });
});

describe("initialization and settings wait", () => {
    it("loads existing chats from the adapter", async () => {
        const adapter = new InMemoryChatAdapter();
        const idA = await adapter.createChat("char-1", "Alpha");
        const idB = await adapter.createChat("char-2", "Beta");

        const { store } = await createStore(adapter);

        expect(store.chats.map((c) => c.id)).toEqual([idA, idB]);
    });

    it("starts with no chats and logs the failure when the adapter cannot load", async () => {
        const adapter = new InMemoryChatAdapter();
        await adapter.createChat("char-1", "Unreachable");
        vi.spyOn(adapter, "getAllChats").mockRejectedValue(new Error("disk unavailable"));
        const logError = muteLogger("error").error;

        const { store } = await createStore(adapter);

        expect(store.chats).toEqual([]);
        expect(logError).toHaveBeenCalledWith("Failed to load chats", expect.any(Error));
    });

    it("waitForSettings resolves without warning once settings finish loading", async () => {
        const { store } = await createStore();
        vi.useFakeTimers();
        settings.isLoaded = false;
        const warn = muteLogger("warn").warn;

        let settled = false;
        const waiting = store.waitForSettings().then(() => (settled = true));
        await vi.advanceTimersByTimeAsync(250);
        expect(settled).toBe(false);
        settings.isLoaded = true;
        await vi.advanceTimersByTimeAsync(100);

        await expect(waiting).resolves.toBe(true);
        expect(warn).not.toHaveBeenCalled();
    });

    it("waitForSettings gives up with a warning after five seconds", async () => {
        const { store } = await createStore();
        vi.useFakeTimers();
        settings.isLoaded = false;
        const warn = muteLogger("warn").warn;

        const waiting = store.waitForSettings();
        await vi.advanceTimersByTimeAsync(4900);
        expect(warn).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(200);

        await waiting;
        expect(warn).toHaveBeenCalledWith(
            "ChatStore: Settings did not load in time, using defaults"
        );
    });
});
