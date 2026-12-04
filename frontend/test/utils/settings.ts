/**
 * @fileoverview Shared settings and LLM config fixtures.
 */
import { onTestFinished, vi } from "vitest";
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import { settings } from "@/lib/stores/settings.svelte";
import {
    LLMConfigSchema,
    SettingsSchema,
    type LLMConfig,
    type Settings,
} from "@/lib/types/IDataModel";

/**
 * Builds valid settings with every schema default filled in. `llmConfigs` stays empty and no
 * config is active, because stores treat "no config" as the Mock provider.
 * Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the schema defaults.
 * @returns Schema-parsed settings.
 */
export function createTestSettings(
    overrides: Partial<z.input<typeof SettingsSchema>> = {}
): Settings {
    return apply(SettingsSchema, overrides);
}

/**
 * Builds a valid OpenAI provider config with generation parameters set.
 * Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture. Pass `provider` to pick another one.
 * @returns A schema-parsed config.
 */
export function createTestLLMConfig(
    overrides: Partial<z.input<typeof LLMConfigSchema>> = {}
): LLMConfig {
    return apply(LLMConfigSchema, {
        provider: "OpenAI",
        id: "config-1",
        name: "기본 모델",
        model: "gpt-4",
        apiKey: "test-key",
        baseURL: "https://api.openai.com/v1",
        enabled: true,
        generationParameters: {
            temperature: 0.7,
            maxInputTokens: 4096,
            maxOutputTokens: 2048,
            topP: 0.95,
            topK: 40,
            frequencyPenalty: 0,
            presencePenalty: 0,
        },
        ...overrides,
    });
}

/**
 * Puts the settings store into a loaded state with fresh fixture values.
 * @param overrides - Fields to set on top of the schema defaults.
 */
export function resetSettingsState(overrides: Partial<z.input<typeof SettingsSchema>> = {}): void {
    settings.isLoaded = true;
    settings.value = createTestSettings(overrides);
}

/**
 * Like {@link resetSettingsState}, and stops the store from saving. The save spy is restored when the
 * test finishes.
 * @param overrides - Fields to set on top of the schema defaults.
 */
export function resetSettings(overrides: Partial<z.input<typeof SettingsSchema>> = {}): void {
    resetSettingsState(overrides);
    const save = vi.spyOn(settings, "save").mockResolvedValue(undefined);
    onTestFinished(() => save.mockRestore());
}
