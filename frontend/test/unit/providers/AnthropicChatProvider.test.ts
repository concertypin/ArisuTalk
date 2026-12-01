import { beforeEach, describe, it, expect, vi } from "vitest";
import { AnthropicChatProvider } from "@/lib/providers/chat/AnthropicChatProvider";
import { lastChatModelOptions, resetChatModelOptions } from "@test/utils/mock/chatModel";
import { describeChatProviderContract } from "./chatProviderContract";

vi.mock("@langchain/anthropic", async () => {
    const { createMockChatModel } = await import("@test/utils/mock/chatModel");
    return {
        ChatAnthropic: createMockChatModel({
            response: "Anthropic response",
            chunks: ["Anthropic", " ", "stream"],
        }),
    };
});

describeChatProviderContract({
    name: "AnthropicChatProvider",
    id: "ANTHROPIC",
    displayName: "Anthropic",
    descriptionIncludes: "Claude",
    connect: AnthropicChatProvider.factory.connect,
    mockedResponse: "Anthropic response",
    mockedStreamText: "Anthropic stream",
    settings: {
        apiKey: "test-api-key",
        model: "claude-sonnet-4-20250514",
        generationParameters: { temperature: 0.7, maxOutputTokens: 1000 },
    },
});

describe("AnthropicChatProvider client options", () => {
    beforeEach(resetChatModelOptions);

    it("falls back to the default model and allows browser access", async () => {
        await AnthropicChatProvider.factory.connect({ apiKey: "test-key" });

        const options = lastChatModelOptions();
        expect(options.model).toBe("claude-sonnet-4-5-20250929");
        expect(options.clientOptions?.dangerouslyAllowBrowser).toBe(true);
    });

    it.each([
        ["defaults to 4096 when no output limit is set", undefined, 4096],
        ["follows the configured output limit", 1000, 1000],
    ])("max tokens %s", async (_, maxOutputTokens, expected) => {
        await AnthropicChatProvider.factory.connect({
            apiKey: "test-key",
            generationParameters: { maxOutputTokens },
        });

        expect(lastChatModelOptions().maxTokens).toBe(expected);
    });
});
