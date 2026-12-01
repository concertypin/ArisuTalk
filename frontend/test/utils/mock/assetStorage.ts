/**
 * @fileoverview Mock asset storage for component tests that render assets without OPFS.
 */
import { vi, type Mocked } from "vitest";
import type { IAssetStorageAdapter } from "@/lib/interfaces/IAssetStorageAdapter";

/**
 * Creates an asset storage whose assets live at `local://opfs/<name>` and resolve to
 * `blob:mock-url-<name>`. Override a method with `mockImplementation` where a test needs more.
 * @returns A fresh mock with every method of the adapter.
 */
export function createMockAssetStorage(): Mocked<IAssetStorageAdapter> {
    return {
        init: vi.fn(async () => {}),
        saveAsset: vi.fn(async (name: string) => new URL(`local://opfs/${name}`)),
        getAssetUrl: vi.fn(async (url: URL) => `blob:mock-url-${url.pathname.split("/").pop()}`),
        getAssetBlob: vi.fn(async () => new Blob()),
        deleteAsset: vi.fn(async () => {}),
    };
}
