import { describe, it, expect, vi } from "vitest";
import { api } from "@worker/cardparse/main";
import { readAll } from "@worker/cardparse/shared";
import type { LogBridgeReceiver } from "@common/logger/LogBridge";
import type { StandardLogEntry } from "@common/logger/Logger";
import { createTestCharacter } from "@test/utils/character";
import { createTestAsset } from "@test/utils/asset";

// A Node test context has no worker endpoint for `expose` to attach to.
vi.mock("comlink", () =>
    import("@test/utils/mock/comlink").then((mock) => mock.importComlinkWithoutExpose())
);

/** CBOR encoding of an empty map: valid CBOR that is not a character. */
const EMPTY_CBOR_MAP = new Uint8Array([0xa0]);

function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
    return readAll(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw")));
}

function recordingReceiver() {
    const logs: StandardLogEntry[] = [];
    const receiver: LogBridgeReceiver = {
        receiveLog: (entry) => void logs.push(entry),
        receiveStructuredLog: () => {},
    };
    return { receiver, logs };
}

describe("cardparse worker entry point", () => {
    it("exposes its api over comlink when the module loads", async () => {
        // `expose` runs at import time, and Vitest clears mock calls before each test.
        // Load a fresh copy of the module (and its mocked comlink) inside the test instead.
        vi.resetModules();
        const { expose } = await import("comlink");
        const { api: freshApi } = await import("@worker/cardparse/main");

        expect(expose).toHaveBeenCalledTimes(1);
        expect(expose).toHaveBeenCalledWith(freshApi);
    });

    it("exports and parses a character with binary assets through the exposed api", async () => {
        const character = createTestCharacter({
            assets: {
                assets: [
                    createTestAsset({
                        id: "asset-bytes",
                        name: "bytes.bin",
                        mimeType: "application/octet-stream",
                        data: new Uint8Array([9, 8, 7, 0, 255]),
                    }),
                ],
            },
        });

        const packed = await api.exportCharacter(character);
        const parsed = await api.parseCharacter(packed);

        expect(parsed.success).toBe(true);
        expect(parsed).toEqual({ success: true, data: character });
    });

    it("reports a schema mismatch as a failed result instead of throwing", async () => {
        const result = await api.parseCharacter((await deflate(EMPTY_CBOR_MAP)).buffer);

        expect(result).toEqual({ success: false, error: "Failed to parse character" });
    });

    describe("setLogReceiver", () => {
        it("announces the connection to the receiver", () => {
            const { receiver, logs } = recordingReceiver();

            api.setLogReceiver(receiver);

            expect(logs).toHaveLength(1);
            expect(logs[0]).toMatchObject({
                level: "info",
                message: "Card parse worker connected to telemetry",
            });
        });

        it("makes parse and export report their progress to the receiver", async () => {
            const { receiver, logs } = recordingReceiver();
            api.setLogReceiver(receiver);
            logs.length = 0;
            const character = createTestCharacter();

            const packed = await api.exportCharacter(character);
            await api.parseCharacter(packed);

            expect(logs.map((entry) => [entry.level, entry.message])).toEqual([
                ["debug", "Exporting character card..."],
                ["debug", "Parsing character card..."],
                ["info", "Character parsed successfully"],
            ]);
            expect(logs[2].data).toEqual([{ id: character.id, name: character.name }]);
        });

        it("logs an error entry when a card does not validate", async () => {
            const { receiver, logs } = recordingReceiver();
            api.setLogReceiver(receiver);
            logs.length = 0;
            const emptyMap = await deflate(EMPTY_CBOR_MAP);

            await api.parseCharacter(emptyMap.buffer);

            expect(logs.map((entry) => entry.level)).toEqual(["debug", "error"]);
            expect(logs[1].message).toBe("Failed to parse character");
        });
    });
});
