/**
 * @fileoverview Helpers for tests that stub `fetch` and inspect the requests it received.
 */
import { onTestFinished, vi, type Mock } from "vitest";
import { setTokenProvider } from "@/lib/api/client";

/** Phonebook host the tests configure, so no test talks to the production one. */
export const PHONEBOOK_TEST_URL = "https://phonebook.test";

/**
 * Reads the URL out of the first argument of a `fetch` call.
 * @param input - The `input` argument that was passed to `fetch`.
 * @returns The URL as a string.
 */
export function requestUrl(input: string | URL | Request): string {
    return input instanceof Request ? input.url : String(input);
}

/**
 * Replaces the global `fetch` with a mock for the current test, so nothing reaches the network.
 * @returns The mock, to set answers and to read the requests.
 */
export function stubFetch(): Mock<typeof fetch> {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    onTestFinished(() => {
        vi.unstubAllGlobals();
    });
    return fetchMock;
}

/**
 * Points the Phonebook API client at a test host for the current test and clears the token provider
 * the test may have set. The environment is restored when the test finishes.
 * @param baseUrl - The host the client sends to. Defaults to {@link PHONEBOOK_TEST_URL}.
 */
export function stubPhonebookEnv(baseUrl: string = PHONEBOOK_TEST_URL): void {
    vi.stubEnv("VITE_PHONEBOOK_BASE_URL", baseUrl);
    onTestFinished(() => {
        setTokenProvider(null);
        vi.unstubAllEnvs();
    });
}

/**
 * Reads the URL and init of the n-th call of a `fetch` mock.
 * @param fetchMock - The mock from {@link stubFetch}.
 * @param index - Which call, counted from 0. Defaults to the first.
 * @throws {Error} When the mock was called fewer times, so the test fails with a readable message.
 */
export function requestAt(
    fetchMock: Mock<typeof fetch>,
    index = 0
): { url: string; init: RequestInit } {
    const call = fetchMock.mock.calls[index];
    if (!call) {
        throw new Error(
            `fetch was called ${fetchMock.mock.calls.length} time(s), so call ${index + 1} is missing`
        );
    }
    const [input, init] = call;
    return { url: requestUrl(input), init: init ?? {} };
}

/**
 * Builds a JSON `Response`, as the Phonebook API sends.
 * @param body - Serialized as the response body.
 * @param status - HTTP status. Defaults to 200.
 */
export function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status });
}
