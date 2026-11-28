/**
 * @fileoverview Tests for the cloud backend integration layer. Only `fetch` is stubbed, so the real
 * API client runs and the tests check the requests the service sends and how it maps the answers.
 */
import { beforeEach, describe, expect, test, type Mock } from "vitest";
import { setTokenProvider } from "@/lib/api/client";
import { checkHealth, getUserProfile } from "@/lib/services/subservice";
import {
    PHONEBOOK_TEST_URL,
    jsonResponse,
    requestAt,
    stubFetch,
    stubPhonebookEnv,
} from "@test/utils/fetch";
import { muteLogger } from "@test/utils/logger";

describe("subservice", () => {
    let fetchMock: Mock<typeof fetch>;

    /** URL, method and headers of the n-th `fetch` call. */
    function sentRequest(index = 0) {
        const { url, init } = requestAt(fetchMock, index);
        return { url, method: init.method, headers: new Headers(init.headers) };
    }

    beforeEach(() => {
        fetchMock = stubFetch();
        stubPhonebookEnv();
        muteLogger("error", "info");
    });

    describe("checkHealth", () => {
        test("asks the unauthenticated root endpoint and reports connected with the server message", async () => {
            fetchMock.mockResolvedValue(jsonResponse("Hello"));

            const res = await checkHealth();

            expect(sentRequest()).toMatchObject({ url: `${PHONEBOOK_TEST_URL}/`, method: "GET" });
            expect(res).toEqual({
                ok: true,
                status: 200,
                data: { connected: true, message: "Hello" },
            });
        });

        test("forwards the status and error message of an HTTP failure", async () => {
            fetchMock.mockResolvedValue(jsonResponse({ message: "maintenance" }, 503));
            const res = await checkHealth();
            expect(res).toEqual({ ok: false, status: 503, error: "maintenance" });
        });

        test("reports a network failure as an error result instead of throwing", async () => {
            fetchMock.mockRejectedValue(new Error("offline"));
            const res = await checkHealth();
            expect(res).toEqual({ ok: false, status: 0, error: "offline" });
        });
    });

    describe("getUserProfile", () => {
        test("validates the session with an authenticated POST /api/check and returns a minimal profile", async () => {
            setTokenProvider(async () => "jwt-abc");
            fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

            const res = await getUserProfile();

            const request = sentRequest();
            expect(request).toMatchObject({
                url: `${PHONEBOOK_TEST_URL}/api/check`,
                method: "POST",
            });
            expect(request.headers.get("Authorization")).toBe("Bearer jwt-abc");
            expect(res.ok).toBe(true);
        });

        test("forwards an authorization failure instead of returning a profile", async () => {
            fetchMock.mockResolvedValue(jsonResponse({ message: "Unauthorized" }, 401));
            const res = await getUserProfile();
            expect(res).toEqual({ ok: false, status: 401, error: "Unauthorized" });
        });
    });
});
