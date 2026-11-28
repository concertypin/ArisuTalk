import { assert, describe, it, expect } from "vitest";
import {
    remapAssetToUint8Array,
    blobToUint8Array,
    collectTransferableBuffers,
} from "@/features/character/utils/assetEncoding";
import type { AssetEntity } from "@arisutalk/character-spec/v0/Character/Assets";
import { createTestAsset } from "@test/utils/asset";
import { muteLogger } from "@test/utils/logger";
import { createMockAssetStorage } from "@test/utils/mock/assetStorage";

describe.concurrent("blobToUint8Array", () => {
    it("should convert a Blob to Uint8Array", async () => {
        const testData = new Uint8Array([1, 2, 3, 4, 5]);
        const blob = new Blob([testData]);

        const result = await blobToUint8Array(blob);

        expect(result).toBeInstanceOf(Uint8Array);
        expect(result).toEqual(testData);
    });

    it("should handle empty Blob", async () => {
        const blob = new Blob([]);
        const result = await blobToUint8Array(blob);

        expect(result).toBeInstanceOf(Uint8Array);
        expect(result.length).toBe(0);
    });

    it("should handle large Blob (1MB)", async () => {
        const largeData = new Uint8Array(1024 * 1024); // 1MB
        for (let i = 0; i < largeData.length; i++) {
            largeData[i] = i % 256;
        }
        const blob = new Blob([largeData]);

        const result = await blobToUint8Array(blob);

        expect(result).toBeInstanceOf(Uint8Array);
        expect(result.length).toBe(1024 * 1024);
        expect(result[0]).toBe(0);
        expect(result[1000]).toBe(1000 % 256);
    });
});

describe.concurrent("remapAssetToUint8Array", () => {
    describe("Uint8Array handling", () => {
        it("should leave Uint8Array data unchanged", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([1, 2, 3]),
            });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result).toEqual(asset);
            expect(result.data).toBeInstanceOf(Uint8Array);
            expect(storage.init).not.toHaveBeenCalled();
        });

        it("should handle empty Uint8Array", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([]),
            });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBeInstanceOf(Uint8Array);
            expect(result.data).toHaveLength(0);
        });

        it("should handle large Uint8Array (1MB)", async () => {
            const storage = createMockAssetStorage();
            const largeData = new Uint8Array(1024 * 1024);
            const asset = createTestAsset({
                mimeType: "application/octet-stream",
                data: largeData,
            });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBe(largeData);
        });
    });

    describe("Remote URL handling", () => {
        it("should leave http:// URLs unchanged", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({ data: "http://example.com/image.png" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result).toEqual(asset);
            expect(result.data).toBe("http://example.com/image.png");
            expect(storage.init).not.toHaveBeenCalled();
        });

        it("should leave https:// URLs unchanged", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({ data: "https://example.com/image.png" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result).toEqual(asset);
            expect(result.data).toBe("https://example.com/image.png");
        });

        it("should handle URLs with query parameters", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({
                data: "https://example.com/image.png?size=large&format=webp",
            });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBe("https://example.com/image.png?size=large&format=webp");
        });
    });

    describe("Local file handling", () => {
        it("should convert local: URL to Uint8Array", async () => {
            const storage = createMockAssetStorage();
            const testData = new Uint8Array([10, 20, 30]);
            const blob = new Blob([testData]);
            storage.getAssetBlob.mockResolvedValue(blob);

            const asset = createTestAsset({ data: "local://asset-id-123" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(storage.init).toHaveBeenCalled();
            expect(storage.getAssetBlob).toHaveBeenCalledWith(new URL("local://asset-id-123"));
            expect(result.data).toBeInstanceOf(Uint8Array);
            expect(result.data).toEqual(testData);
        });

        it("should throw error when local file fetch fails", async () => {
            const storage = createMockAssetStorage();
            storage.getAssetBlob.mockRejectedValue(new Error("File not found"));

            const asset = createTestAsset({ data: "local://missing-id" });

            await expect(remapAssetToUint8Array(asset, storage)).rejects.toThrow("File not found");
        });

        it("should handle non-Error rejection from storage", async () => {
            const storage = createMockAssetStorage();
            storage.getAssetBlob.mockRejectedValue("String error");

            const asset = createTestAsset({ data: "local://error-id" });

            await expect(remapAssetToUint8Array(asset, storage)).rejects.toThrow("String error");
        });
    });

    describe("Data URL handling", () => {
        it("should convert valid base64 data URL to Uint8Array", async () => {
            const storage = createMockAssetStorage();
            // "Hello" in base64
            const asset = createTestAsset({
                mimeType: "text/plain",
                data: "data:text/plain;base64,SGVsbG8=",
            });

            const result = await remapAssetToUint8Array(asset, storage);

            assert(result.data instanceof Uint8Array);
            const decoded = new TextDecoder().decode(result.data);
            expect(decoded).toBe("Hello");
        });

        it("should handle PNG image data URL", async () => {
            const storage = createMockAssetStorage();
            // 1x1 transparent PNG
            const pngBase64 =
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
            const asset = createTestAsset({ data: `data:image/png;base64,${pngBase64}` });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBeInstanceOf(Uint8Array);
            expect(result.data).not.toHaveLength(0);
        });

        it("should handle data URL with charset parameter", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({
                mimeType: "text/plain",
                data: "data:text/plain;charset=utf-8;base64,SGVsbG8gV29ybGQ=",
            });

            const result = await remapAssetToUint8Array(asset, storage);

            assert(result.data instanceof Uint8Array);
            const decoded = new TextDecoder().decode(result.data);
            expect(decoded).toBe("Hello World");
        });

        it("should handle empty base64 data", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({
                mimeType: "text/plain",
                data: "data:text/plain;base64,",
            });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBeInstanceOf(Uint8Array);
            expect(result.data).toHaveLength(0);
        });

        it("should handle different MIME types", async () => {
            const storage = createMockAssetStorage();
            const mimeTypes = [
                "image/jpeg",
                "image/webp",
                "video/mp4",
                "application/pdf",
                "audio/mpeg",
            ];
            for (const mimeType of mimeTypes) {
                const asset = createTestAsset({
                    mimeType,
                    data: `data:${mimeType};base64,SGVsbG8=`,
                });

                const result = await remapAssetToUint8Array(asset, storage);

                expect(result.data).toBeInstanceOf(Uint8Array);
                expect(result.mimeType).toBe(mimeType);
            }
        });
    });

    describe("Edge cases", () => {
        it("should leave unknown format as is", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({ mimeType: "text/plain", data: "file:///some/path" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result).toEqual(asset);
            expect(result.data).toBe("file:///some/path");
        });

        it("should handle empty string data", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({ mimeType: "text/plain", data: "" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.data).toBe("");
        });

        it("should preserve asset metadata", async () => {
            const storage = createMockAssetStorage();
            const asset = createTestAsset({ data: "https://example.com/test.png" });

            const result = await remapAssetToUint8Array(asset, storage);

            expect(result.name).toBe(asset.name);
            expect(result.mimeType).toBe(asset.mimeType);
        });
    });
});

describe.concurrent("collectTransferableBuffers", () => {
    it("should collect ArrayBuffers from Uint8Array assets", () => {
        const assets: AssetEntity[] = [
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([1, 2, 3]),
            }),
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([4, 5, 6]),
            }),
        ];

        const buffers = collectTransferableBuffers(assets);

        expect(buffers).toHaveLength(2);
        expect(buffers[0]).toBeInstanceOf(ArrayBuffer);
        expect(buffers[1]).toBeInstanceOf(ArrayBuffer);
    });

    it("should filter out non-Uint8Array assets", () => {
        const assets: AssetEntity[] = [
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([1, 2, 3]),
            }),
            createTestAsset({ data: "https://example.com/image.png" }),
            createTestAsset({ mimeType: "text/plain", data: "data:text/plain;base64,SGVsbG8=" }),
        ];

        const buffers = collectTransferableBuffers(assets);

        expect(buffers).toHaveLength(1);
        expect(buffers[0]).toBeInstanceOf(ArrayBuffer);
    });

    it("should return empty array when no Uint8Array assets", () => {
        const assets: AssetEntity[] = [createTestAsset({ data: "https://example.com/image.png" })];

        const buffers = collectTransferableBuffers(assets);

        expect(buffers).toHaveLength(0);
    });

    it("should handle empty asset array", () => {
        const buffers = collectTransferableBuffers([]);

        expect(buffers).toHaveLength(0);
    });

    it("should handle mixed asset types", () => {
        const assets: AssetEntity[] = [
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([1, 2, 3]),
            }),
            createTestAsset({ data: "http://example.com/image.png" }),
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([4, 5, 6]),
            }),
            createTestAsset({ mimeType: "image/jpeg", data: "https://example.com/photo.jpg" }),
            createTestAsset({
                mimeType: "application/octet-stream",
                data: new Uint8Array([7, 8, 9]),
            }),
        ];

        const buffers = collectTransferableBuffers(assets);

        expect(buffers).toHaveLength(3);
        buffers.forEach((buffer) => {
            expect(buffer).toBeInstanceOf(ArrayBuffer);
        });
    });
});

// These read the global Logger, so they run one at a time, apart from the concurrent groups.
describe("remapAssetToUint8Array logging", () => {
    it("should warn and leave malformed data URL (no comma) as is", async () => {
        const logger = muteLogger("warn");
        const storage = createMockAssetStorage();
        const asset = createTestAsset({
            mimeType: "text/plain",
            data: "data:text/plain;base64SGVsbG8=", // Missing comma
        });

        const result = await remapAssetToUint8Array(asset, storage);

        expect(result.data).toBe("data:text/plain;base64SGVsbG8=");
        expect(logger.warn).toHaveBeenCalledWith(
            "Malformed data URL (no comma), leaving as is:",
            expect.stringContaining("data:text/plain;base64SGVsbG8")
        );
    });

    it("should handle invalid base64 gracefully", async () => {
        const logger = muteLogger("error");
        const storage = createMockAssetStorage();
        const asset = createTestAsset({
            mimeType: "text/plain",
            data: "data:text/plain;base64,!!!INVALID!!!",
        });

        const result = await remapAssetToUint8Array(asset, storage);

        expect(result.data).toBe("data:text/plain;base64,!!!INVALID!!!");
        expect(logger.error).toHaveBeenCalledWith(
            "Failed to decode base64 data URL:",
            expect.anything()
        );
    });
});
