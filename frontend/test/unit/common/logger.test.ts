// @vitest-environment jsdom
import { describe, it, expect, beforeEach, expectTypeOf, vi } from "vitest";
import { Logger } from "@common/logger/Logger";
import { createLogBridgeSender, createLogBridgeReceiver } from "@common/logger/LogBridge";
import { afterEach, onTestFinished } from "vitest";
import { createFailingStorage, stubGlobalGetter, stubLocalStorage } from "@test/utils/globals";
import { captureLogs } from "@test/utils/logger";

vi.unmock("@common/logger/Logger");

describe("Logger Class", () => {
    beforeEach(() => {
        Logger.reset();
        Logger.clearListeners();
        localStorage.clear();
    });

    it("should have standard logging methods", () => {
        expectTypeOf(Logger.info).toBeFunction();
        expectTypeOf(Logger.log).toBeFunction();
        expectTypeOf(Logger.warn).toBeFunction();
        expectTypeOf(Logger.error).toBeFunction();
    });

    it("should have verbose logging methods", () => {
        expectTypeOf(Logger.debug).toBeFunction();
        expectTypeOf(Logger.trace).toBeFunction();
        expectTypeOf(Logger.verbose).toBeFunction();
    });

    it("should have structured logging method", () => {
        expectTypeOf(Logger.structured).toBeFunction();
    });

    it("should trigger a hook when a log is emitted", () => {
        const listener = vi.fn();
        Logger.onLog(listener);

        Logger.info("Hello, world!", { meta: "data" });

        expect(listener).toHaveBeenCalledWith(
            expect.objectContaining({
                message: "Hello, world!",
                level: "info",
                data: [{ meta: "data" }],
            })
        );
    });

    it("should trigger a hook for all log levels", () => {
        const listener = vi.fn();
        Logger.onLog(listener);

        Logger.info("info");
        Logger.log("log");
        Logger.warn("warn");
        Logger.error("error");
        Logger.debug("debug");
        Logger.verbose("verbose");
        Logger.trace("trace");

        expect(listener).toHaveBeenCalledTimes(7);
    });

    it("should trigger a hook when a structured event is emitted", () => {
        const listener = vi.fn();
        Logger.onLog(listener);

        Logger.structured("chat.message.send", {
            chatId: "chat-123",
            messageLength: 42,
        });

        expect(listener).toHaveBeenCalledWith(
            expect.objectContaining({
                level: "chat.message.send",
                data: { chatId: "chat-123", messageLength: 42 },
            })
        );
    });

    it("should support listener removal via returned cleanup function", () => {
        const listener = vi.fn();
        const cleanup = Logger.onLog(listener);

        Logger.info("First message");
        expect(listener).toHaveBeenCalledTimes(1);

        cleanup();

        Logger.info("Second message");
        expect(listener).toHaveBeenCalledTimes(1); // Still 1
    });

    it("should support explicit listener removal via offLog", () => {
        const listener = vi.fn();
        Logger.onLog(listener);

        Logger.info("First message");
        expect(listener).toHaveBeenCalledTimes(1);

        Logger.offLog(listener);

        Logger.info("Second message");
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("should support log level get/set and persistence", () => {
        Logger.setLevel("debug");
        expect(Logger.getLevel()).toBe("debug");
        expect(localStorage.getItem("arisutalk:logLevel")).toBe("debug");

        Logger.setLevel("error");
        expect(Logger.getLevel()).toBe("error");
        expect(localStorage.getItem("arisutalk:logLevel")).toBe("error");
    });
});

describe("LogBridge", () => {
    beforeEach(() => {
        Logger.clearListeners();
    });

    it("should forward logs from sender to receiver", async () => {
        const receiver = createLogBridgeReceiver();
        const sender = createLogBridgeSender(receiver);

        const listener = vi.fn();
        Logger.onLog(listener);

        sender.info("message from worker", { foo: "bar" });

        // Wait for dynamic import and promise in receiver
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(listener).toHaveBeenCalledWith(
            expect.objectContaining({
                level: "info",
                message: "message from worker",
                data: [{ foo: "bar" }],
            })
        );
    });

    it("should forward all log levels via bridge", async () => {
        const receiver = createLogBridgeReceiver();
        const sender = createLogBridgeSender(receiver);
        const listener = vi.fn();
        Logger.onLog(listener);

        sender.info("info");
        sender.warn("warn");
        sender.error("error");
        sender.debug("debug");
        sender.verbose("verbose");
        sender.trace("trace");

        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(listener).toHaveBeenCalledTimes(6);
    });

    it("should forward structured logs from sender to receiver", async () => {
        const receiver = createLogBridgeReceiver();
        const sender = createLogBridgeSender(receiver);

        const listener = vi.fn();
        Logger.onLog(listener);

        sender.structured("worker.status", { workerName: "test", status: "ready" });

        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(listener).toHaveBeenCalledWith(
            expect.objectContaining({
                level: "worker.status",
                data: { workerName: "test", status: "ready" },
            })
        );
    });
});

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
