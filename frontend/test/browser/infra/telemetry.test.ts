import { describe, it, expect, beforeEach } from "vitest";
import { muteLogger, type LoggerSpies } from "@test/utils/logger";
import "@/lib/services/telemetry"; // This should register the event listeners

describe("Telemetry Service", () => {
    let mockStructured: LoggerSpies<"structured">["structured"];

    beforeEach(() => {
        mockStructured = muteLogger("structured").structured;
    });

    it("should register global error listener and log error.uncaught", () => {
        const error = new Error("Test unhandled error");
        const event = new ErrorEvent("error", {
            error,
            message: error.message,
        });

        window.dispatchEvent(event);

        expect(mockStructured).toHaveBeenCalledWith(
            "error.uncaught",
            expect.objectContaining({
                errorMessage: error.message,
                errorStack: error.stack,
            })
        );
    });

    it("should register global unhandledrejection listener and log error.uncaught", () => {
        const reason = new Error("Test promise rejection");
        const promise = Promise.reject(reason);
        // Handle the real rejection so the run does not report it; the event is dispatched by hand.
        promise.catch(() => undefined);
        const event = new PromiseRejectionEvent("unhandledrejection", {
            reason,
            promise,
        });

        window.dispatchEvent(event);

        expect(mockStructured).toHaveBeenCalledWith(
            "error.uncaught",
            expect.objectContaining({
                errorMessage: reason.message,
            })
        );
    });

    it("should handle error event without error object", () => {
        const event = new ErrorEvent("error", {
            message: "Just a message",
        });

        window.dispatchEvent(event);

        expect(mockStructured).toHaveBeenCalledWith(
            "error.uncaught",
            expect.objectContaining({
                errorMessage: "Just a message",
            })
        );
    });
});
