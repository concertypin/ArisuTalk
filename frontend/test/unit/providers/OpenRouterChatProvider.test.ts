import { beforeEach, describe, it, expect, vi } from "vitest";
import { OpenRouterChatProvider } from "@/lib/providers/chat/OpenRouterChatProvider";
import { lastChatModelOptions, resetChatModelOptions } from "@test/utils/mock/chatModel";
import { describeChatProviderContract } from "./chatProviderContract";

vi.mock("@langchain/openai", async () => {
    const { createMockChatModel } = await import("@test/utils/mock/chatModel");
    return {
        ChatOpenAI: createMockChatModel({
            response: "OpenRouter response",
            chunks: ["OpenRouter", " ", "stream"],
        }),
    };
});

describeChatProviderContract({
    name: "OpenRouterChatProvider",
    id: "OPENROUTER",
    displayName: "OpenRouter",
    descriptionIncludes: "OpenRouter",
    connect: OpenRouterChatProvider.factory.connect,
    mockedResponse: "OpenRouter response",
    mockedStreamText: "OpenRouter stream",
    settings: { apiKey: "test-key", model: "mistral-7b" },
});

describe("OpenRouterChatProvider client options", () => {
    beforeEach(resetChatModelOptions);

    it("falls back to the free default model and the OpenRouter endpoint", async () => {
        await OpenRouterChatProvider.factory.connect({ apiKey: "test-key" });

        const options = lastChatModelOptions();
        expect(options.model).toBe("mistralai/devstral-2512:free");
        expect(options.configuration?.baseURL).toBe("https://api.openrouter.ai/v1");
    });

    it("uses the configured base URL instead of the default", async () => {
        await OpenRouterChatProvider.factory.connect({
            apiKey: "test-key",
            baseURL: "https://proxy.example/v1",
        });

        expect(lastChatModelOptions().configuration?.baseURL).toBe("https://proxy.example/v1");
    });
});
