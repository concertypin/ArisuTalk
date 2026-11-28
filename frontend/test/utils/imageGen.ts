/**
 * @fileoverview Shared image generation config fixture.
 */
import { ImageGenConfigSchema, type ImageGenConfig } from "@/lib/types/IDataModel";

/**
 * Builds an image generation config with the schema defaults applied. Overrides are spread on top of
 * the parsed result, so a test can pass values the schema rejects (an empty key, a zero size).
 * Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the parsed config.
 * @returns An image generation config.
 */
export function createTestImageGenConfig(overrides: Partial<ImageGenConfig> = {}): ImageGenConfig {
    return { ...ImageGenConfigSchema.parse({ apiKey: "key-123" }), ...overrides };
}
