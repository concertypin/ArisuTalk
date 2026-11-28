import { describe, it, expect, vi } from "vitest";
import { LangChainBaseProvider } from "@/lib/providers/chat/LangChainBaseProvider";
import { AIMessageChunk, HumanMessage } from "@langchain/core/messages";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { IterableReadableStream } from "@langchain/core/utils/stream";
import { FakeChatModel } from "@langchain/core/utils/testing";
import { Logger } from "@common/logger/Logger";
import { muteLogger } from "@test/utils/logger";

// Concrete implementation for testing
class TestProvider extends LangChainBaseProvider<"MOCK"> {
    id = "MOCK";
    name = "Test Provider";
    description = "Test Provider";
    client: BaseChatModel;

    constructor(client: BaseChatModel) {
        super();
        this.client = client;
    }

    isReady() {
        return true;
    }
}

/** A model whose `invoke` answers with the given message. */
function modelReplying(message: AIMessageChunk): FakeChatModel {
    const model = new FakeChatModel({});
    vi.spyOn(model, "invoke").mockResolvedValue(message);
    return model;
}

/** A model whose `stream` yields what `chunks` produces, given the abort signal of the request. */
function modelStreaming(
    chunks: (signal: AbortSignal | undefined) => AsyncGenerator<AIMessageChunk>
): FakeChatModel {
    const model = new FakeChatModel({});
    vi.spyOn(model, "stream").mockImplementation(async (_input, options) =>
        IterableReadableStream.fromAsyncGenerator(chunks(options?.signal))
    );
    return model;
}

/** Joins everything the provider streams. */
async function streamText(provider: TestProvider): Promise<string> {
    let text = "";
    for await (const chunk of provider.stream([new HumanMessage("hi")])) text += chunk;
    return text;
}

describe.concurrent("LangChainBaseProvider", () => {
    it("disconnect does nothing (default implementation)", async () => {
        const provider = new TestProvider(new FakeChatModel({}));
        await expect(provider.disconnect()).resolves.toBeUndefined();
    });

    it("generate returns string content", async () => {
        const provider = new TestProvider(modelReplying(new AIMessageChunk("test response")));
        const result = await provider.generate([new HumanMessage("hi")]);
        expect(result).toBe("test response");
    });

    it("generate serializes non-string content as JSON", async () => {
        const blocks = [{ type: "text", text: "data" }];
        const provider = new TestProvider(modelReplying(new AIMessageChunk({ content: blocks })));
        const result = await provider.generate([new HumanMessage("hi")]);
        expect(result).toBe(JSON.stringify(blocks));
    });

    it("generate handles null/undefined content", async () => {
        const provider = new TestProvider(
            modelReplying(Object.assign(new AIMessageChunk(""), { content: null }))
        );
        const result = await provider.generate([new HumanMessage("hi")]);
        expect(result).toBe("");
    });

    it("generate returns empty string on JSON error", async () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;
        const provider = new TestProvider(
            modelReplying(Object.assign(new AIMessageChunk(""), { content: circular }))
        );
        const result = await provider.generate([new HumanMessage("hi")]);
        expect(result).toBe("");
    });

    it("stream yields chunks", async () => {
        const provider = new TestProvider(
            modelStreaming(async function* () {
                yield new AIMessageChunk("chunk1");
                yield new AIMessageChunk("chunk2");
            })
        );
        expect(await streamText(provider)).toBe("chunk1chunk2");
    });

    it("stream serializes non-string chunk content as JSON", async () => {
        const blocks = [{ type: "text", text: "part" }];
        const provider = new TestProvider(
            modelStreaming(async function* () {
                yield new AIMessageChunk({ content: blocks });
            })
        );
        expect(await streamText(provider)).toBe(JSON.stringify(blocks));
    });

    it("abort ends the stream without error and drops the chunks after it", async () => {
        const provider = new TestProvider(
            modelStreaming(async function* (signal) {
                yield new AIMessageChunk("chunk1");
                // The stream reads ahead, so wait until the consumer had the chance to abort. The timer only
                // bounds the wait when nothing aborts.
                await new Promise((resolve) => {
                    signal?.addEventListener("abort", resolve, { once: true });
                    setTimeout(resolve, 50);
                });
                // A real client throws this when the signal of its request is aborted.
                if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
                yield new AIMessageChunk("chunk2");
            })
        );

        const received: string[] = [];
        for await (const chunk of provider.stream([new HumanMessage("hi")])) {
            received.push(chunk);
            provider.abort();
        }

        expect(received).toEqual(["chunk1"]);
    });

    it("stream rethrows non-abort errors", async () => {
        const model = new FakeChatModel({});
        vi.spyOn(model, "stream").mockRejectedValue(new Error("Network error"));
        const provider = new TestProvider(model);

        await expect(streamText(provider)).rejects.toThrow("Network error");
    });

    it("stream rethrows other DOMExceptions", async () => {
        const model = new FakeChatModel({});
        vi.spyOn(model, "stream").mockRejectedValue(new DOMException("Other error", "OtherError"));
        const provider = new TestProvider(model);

        await expect(streamText(provider)).rejects.toThrow("Other error");
    });
});

// The Logger spy is global, so these tests run one at a time, each in its own group.
describe("LangChainBaseProvider logging", () => {
    it("logs start and complete on generate", async () => {
        muteLogger("structured");
        const provider = new TestProvider(modelReplying(new AIMessageChunk("test response")));
        await provider.generate([new HumanMessage("hi")]);

        expect(Logger.structured).toHaveBeenCalledWith(
            "llm.request.start",
            expect.objectContaining({
                provider: "MOCK",
            })
        );
        expect(Logger.structured).toHaveBeenCalledWith(
            "llm.request.complete",
            expect.objectContaining({
                provider: "MOCK",
            })
        );
    });

    it("logs error on generate failure", async () => {
        muteLogger("structured");
        const model = new FakeChatModel({});
        vi.spyOn(model, "invoke").mockRejectedValue(new Error("Fail"));
        const provider = new TestProvider(model);
        await expect(provider.generate([new HumanMessage("hi")])).rejects.toThrow("Fail");

        expect(Logger.structured).toHaveBeenCalledWith(
            "llm.request.error",
            expect.objectContaining({
                provider: "MOCK",
                errorMessage: "Fail",
            })
        );
    });

    it("logs start and complete on stream", async () => {
        muteLogger("structured");
        const provider = new TestProvider(
            modelStreaming(async function* () {
                yield new AIMessageChunk("chunk");
            })
        );

        await streamText(provider);

        expect(Logger.structured).toHaveBeenCalledWith(
            "llm.request.start",
            expect.objectContaining({
                provider: "MOCK",
            })
        );
        expect(Logger.structured).toHaveBeenCalledWith(
            "llm.request.complete",
            expect.objectContaining({
                provider: "MOCK",
            })
        );
    });
});
