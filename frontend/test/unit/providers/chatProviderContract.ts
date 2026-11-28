/**
 * @fileoverview Behavior every LangChain-backed chat provider shares. Each provider test file mocks its
 * LangChain package with `createMockChatModel` and registers this contract, then adds its own cases.
 */
import { describe, it, expect, expectTypeOf } from "vitest";
import { HumanMessage } from "@langchain/core/messages";
import type { ChatProvider, CommonChatSettings, ProviderType } from "@/lib/interfaces";

/** What a provider test file tells the contract about its provider. */
export type ChatProviderContractOptions<T extends ProviderType> = {
    /** Name of the describe block. */
    name: string;
    /** Expected `provider.id`. */
    id: string;
    /** Expected `provider.name`. */
    displayName: string;
    /** Text the `provider.description` contains. */
    descriptionIncludes: string;
    /** The provider's `factory.connect`. */
    connect: (settings: CommonChatSettings) => Promise<ChatProvider<T>>;
    /** What the mocked model answers to `generate`. */
    mockedResponse: string;
    /** What the mocked model's streamed chunks add up to. */
    mockedStreamText: string;
    /** Connection settings of a working provider. */
    settings: CommonChatSettings;
};

/**
 * Registers the shared provider cases.
 * @param options - How to connect the provider and what its mocked model answers.
 */
export function describeChatProviderContract<T extends ProviderType>(
    options: ChatProviderContractOptions<T>
): void {
    const { connect, settings, mockedResponse, mockedStreamText } = options;

    /** Joins everything a stream yields. */
    async function collect(stream: AsyncGenerator<string, void, unknown>): Promise<string> {
        let text = "";
        for await (const chunk of stream) text += chunk;
        return text;
    }

    describe(options.name, () => {
        it("exposes its metadata after connecting", async () => {
            const provider = await connect(settings);

            expectTypeOf(provider).toExtend<ChatProvider<T>>();
            expect(provider.id).toBe(options.id);
            expect(provider.name).toBe(options.displayName);
            expect(provider.description).toContain(options.descriptionIncludes);
        });

        it("is ready with an API key and not ready without one", async () => {
            expect((await connect({ ...settings, apiKey: "custom-key" })).isReady()).toBe(true);
            expect((await connect({ ...settings, apiKey: "" })).isReady()).toBe(false);
        });

        it("connects with only an API key, falling back to its default model", async () => {
            const provider = await connect({ apiKey: "test-key" });

            expect(provider.isReady()).toBe(true);
        });

        it.each([
            ["one message", [new HumanMessage("Hello, what is 2 + 2?")]],
            ["several messages", [new HumanMessage("First"), new HumanMessage("Second")]],
        ])("generates the model's answer for %s", async (_, messages) => {
            const provider = await connect(settings);

            expect(await provider.generate(messages)).toBe(mockedResponse);
        });

        it("streams the model's chunks in order", async () => {
            const provider = await connect(settings);

            expect(await collect(provider.stream([new HumanMessage("hi")]))).toBe(mockedStreamText);
        });

        it("can stream again after an abort", async () => {
            const provider = await connect(settings);
            const interrupted = provider.stream([new HumanMessage("hi")]);
            await interrupted.next();

            provider.abort();

            expect(await collect(provider.stream([new HumanMessage("hi again")]))).toBe(
                mockedStreamText
            );
        });

        it("disconnects without errors", async () => {
            const provider = await connect(settings);

            await expect(provider.disconnect()).resolves.toBeUndefined();
        });

        it("hands out an independent provider on every connect", async () => {
            const first = await connect({ ...settings, apiKey: "key1" });
            const second = await connect({ ...settings, apiKey: "" });

            expect(first).not.toBe(second);
            expect(first.isReady()).toBe(true);
            expect(second.isReady()).toBe(false);
        });
    });
}
