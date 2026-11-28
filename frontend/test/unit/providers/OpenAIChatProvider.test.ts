import { beforeEach, describe, it, expect, vi } from "vitest";
import { OpenAIChatProvider } from "@/lib/providers/chat/OpenAIChatProvider";
import { lastChatModelOptions, resetChatModelOptions } from "@test/utils/mock/chatModel";
import { describeChatProviderContract } from "./chatProviderContract";

vi.mock("@langchain/openai", async () => {
    const { createMockChatModel } = await import("@test/utils/mock/chatModel");
    return {
        ChatOpenAI: createMockChatModel({
            response: "OpenAI response",
            chunks: ["OpenAI", " ", "stream"],
        }),
    };
});

describeChatProviderContract({
    name: "OpenAIChatProvider",
    id: "OPENAI",
    displayName: "OpenAI",
    descriptionIncludes: "OpenAI",
    connect: OpenAIChatProvider.factory.connect,
    mockedResponse: "OpenAI response",
    mockedStreamText: "OpenAI stream",
    settings: { apiKey: "test-api-key", model: "gpt-4o-mini" },
});

describe("OpenAIChatProvider client options", () => {
    beforeEach(resetChatModelOptions);

    it("falls back to gpt-4o-mini and the official endpoint", async () => {
        await OpenAIChatProvider.factory.connect({ apiKey: "test-key" });

        const options = lastChatModelOptions();
        expect(options.model).toBe("gpt-4o-mini");
        expect(options.configuration?.baseURL).toBeUndefined();
        expect(options.configuration?.dangerouslyAllowBrowser).toBe(true);
    });

    it("uses a custom baseURL for OpenAI-compatible APIs", async () => {
        await OpenAIChatProvider.factory.connect({
            apiKey: "test-key",
            baseURL: "https://my-custom-api.example.com/v1",
        });

        expect(lastChatModelOptions().configuration?.baseURL).toBe(
            "https://my-custom-api.example.com/v1"
        );
    });
});
