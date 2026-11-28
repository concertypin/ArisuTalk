// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from "vitest";
import { Logger } from "@common/logger/Logger";
import { createFailingStorage } from "@test/utils/localStorageMock";
import { stubGlobalGetter, stubLocalStorage } from "@test/utils/globals";
import { captureLogs } from "@test/utils/logger";

vi.unmock("@common/logger/Logger");

const STORAGE_KEY = "arisutalk:logLevel";

describe("Logger level persistence", () => {
    beforeEach(() => {
        stubLocalStorage();
        Logger.clearListeners();
    });

    afterEach(() => {
        // Empty the storage first, so reset() drops the level a test persisted.
        localStorage.clear();
        Logger.reset();
    });

    it("restores the persisted level on reset()", () => {
        localStorage.setItem(STORAGE_KEY, "debug");

        Logger.reset();

        expect(Logger.getLevel()).toBe("debug");
    });

    it("falls back to 'info' when the persisted value is not a known level", () => {
        localStorage.setItem(STORAGE_KEY, "shouting");

        Logger.reset();

        expect(Logger.getLevel()).toBe("info");
    });

    it("falls back to 'info' when nothing is persisted", () => {
        Logger.setLevel("error");
        localStorage.removeItem(STORAGE_KEY);

        Logger.reset();

        expect(Logger.getLevel()).toBe("info");
    });

    it("falls back to 'info' when reading the persisted level throws", () => {
        createFailingStorage("getItem", new Error("SecurityError"));

        Logger.reset();

        expect(Logger.getLevel()).toBe("info");
    });

    it("keeps the new level in memory when persisting it fails", () => {
        const storage = createFailingStorage("setItem", new Error("QuotaExceededError"));

        expect(() => Logger.setLevel("warn")).not.toThrow();

        expect(Logger.getLevel()).toBe("warn");
        expect(storage.getItem(STORAGE_KEY)).toBeNull();
    });
});

// Its own describe: the stub above turns jsdom's `localStorage` accessor into a plain property.
describe("Logger without localStorage access", () => {
    it("works when the localStorage getter throws", () => {
        // Registered first, so it runs after the getter is restored and reads the real storage.
        onTestFinished(() => Logger.reset());
        stubGlobalGetter("localStorage", () => {
            throw new Error("access denied");
        });

        Logger.reset();
        expect(Logger.getLevel()).toBe("info");

        expect(() => Logger.setLevel("debug")).not.toThrow();
        expect(Logger.getLevel()).toBe("debug");
    });
});

describe("Logger listener entries", () => {
    beforeEach(() => {
        Logger.clearListeners();
    });

    it("keeps a string first argument as the message and the rest as data", () => {
        const { entries } = captureLogs();

        Logger.warn("disk almost full", 91, { mount: "/" });

        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({
            level: "warn",
            message: "disk almost full",
            data: [91, { mount: "/" }],
        });
    });

    it("omits data when only a message is logged", () => {
        const { entries } = captureLogs();

        Logger.info("just text");

        expect(entries[0].level).toBe("info");
        expect("data" in entries[0] ? entries[0].data : "missing").toBeUndefined();
    });

    it("serializes a non-string first argument into the message and keeps it in data", () => {
        const { entries } = captureLogs();

        Logger.error({ code: 7 });

        expect(entries[0]).toMatchObject({
            level: "error",
            message: '{"code":7}',
            data: [{ code: 7 }],
        });
    });

    it("delivers entries to every listener and stops after reset()", () => {
        const first = captureLogs();
        const second = captureLogs();

        Logger.info("to both");
        Logger.reset();
        Logger.info("to nobody");

        expect(first.messages()).toEqual(["to both"]);
        expect(second.messages()).toEqual(["to both"]);
    });
});
