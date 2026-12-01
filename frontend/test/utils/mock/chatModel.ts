/**
 * @fileoverview Fake LangChain chat model for provider tests: it replies from a script and records the
 * options its provider constructed it with, so no request leaves the test.
 * Use it as `vi.mock("@langchain/openai", async () => ({ ChatOpenAI: (await import("@test/utils/mock/chatModel")).createMockChatModel({ ... }) }))`.
 */
import { vi } from "vitest";

/** The client options the providers pass on; each provider sets only the ones it knows. */
export type ChatModelOptions = {
    model?: string;
    temperature?: number;
    streaming?: boolean;
    apiKey?: string;
    maxTokens?: number;
    maxCompletionTokens?: number;
    configuration?: { baseURL?: string; dangerouslyAllowBrowser?: boolean };
    clientOptions?: { dangerouslyAllowBrowser?: boolean };
};

const constructed: unknown[] = [];

/**
 * Builds a chat model class that answers `invoke` with `response` and `stream` with `chunks`.
 * @param script - What the fake model replies.
 * @returns A class to return from the `vi.mock` factory of the provider's LangChain package.
 */
export function createMockChatModel(script: { response: string; chunks: string[] }) {
    return class MockChatModel {
        constructor(options: unknown) {
            constructed.push(options);
        }
        invoke = vi
            .fn<() => Promise<{ content: string }>>()
            .mockResolvedValue({ content: script.response });
        stream = vi
            .fn<() => AsyncGenerator<{ content: string }>>()
            .mockImplementation(async function* () {
                for (const chunk of script.chunks) yield { content: chunk };
            });
    };
}

/** Forgets the clients constructed so far, so a test never reads the options of an earlier one. */
export function resetChatModelOptions(): void {
    constructed.length = 0;
}

/** The options the provider passed to the most recently constructed client. */
export function lastChatModelOptions(): ChatModelOptions {
    const options: unknown = constructed.at(-1);
    if (typeof options !== "object" || options === null) {
        throw new Error("No chat model was constructed");
    }
    return options;
}
