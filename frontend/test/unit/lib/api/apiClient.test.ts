import { beforeEach, describe, expect, test, type Mock } from "vitest";
import * as apiClient from "@/lib/api/client";
import { requestAt, stubFetch, stubPhonebookEnv } from "@test/utils/fetch";
import { muteLogger } from "@test/utils/logger";

describe("api client shorthands", () => {
    let fetchMock: Mock<typeof fetch>;

    beforeEach(() => {
        fetchMock = stubFetch();
        fetchMock.mockRejectedValue(new Error("fetch failed"));
        stubPhonebookEnv();
        muteLogger("warn", "error");
    });

    test("get calls fetch with GET and reports the failure", async () => {
        const result = await apiClient.get("/foo");

        expect(requestAt(fetchMock).init.method).toBe("GET");
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.error).toBeTruthy();
        }
    });

    test("post stringifies body when provided", async () => {
        const payload = { a: 1 };

        await apiClient.post("/items", payload);

        expect(requestAt(fetchMock).init.body).toBe(JSON.stringify(payload));
    });

    test("post without body sends no body", async () => {
        const result = await apiClient.post("/items");

        expect(requestAt(fetchMock).init.body).toBeUndefined();
        expect(result.ok).toBe(false);
    });

    test("patch stringifies body when provided", async () => {
        const payload = { b: 2 };

        await apiClient.patch("/items/1", payload);

        const { init } = requestAt(fetchMock);
        expect(init.method).toBe("PATCH");
        expect(init.body).toBe(JSON.stringify(payload));
    });

    test("del calls fetch with DELETE", async () => {
        const result = await apiClient.del("/items/1");

        expect(requestAt(fetchMock).init.method).toBe("DELETE");
        expect(result.ok).toBe(false);
    });

    test("apiRequest returns error response on failure", async () => {
        fetchMock.mockRejectedValue(new Error("network error"));
        const result = await apiClient.get("/x");
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.error).toBe("network error");
        }
    });
});
