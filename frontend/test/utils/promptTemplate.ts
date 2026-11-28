/**
 * @fileoverview Shared prompt template fixtures and a reset helper for the template store.
 */
import { omit } from "lodash-es";
import type { PromptTemplate } from "@/lib/types/promptTemplate";
import { FIXTURE_ISO_TIME } from "@test/utils/fixtureTime";

/** What `promptTemplateStore.create()` takes: a template without its generated fields. */
export type PromptTemplateDraft = Omit<PromptTemplate, "id" | "createdAt" | "updatedAt">;

/**
 * Builds a complete prompt template. Each call returns a fresh object, so tests may mutate it.
 * @param overrides - Fields to set on top of the fixture.
 * @returns A prompt template.
 */
export function createTestPromptTemplate(overrides: Partial<PromptTemplate> = {}): PromptTemplate {
    return {
        id: "tpl-1",
        name: "롤플레이",
        description: "역할극용 템플릿",
        prompts: {
            system: "당신은 이야기 속 인물입니다.",
            generation: "역할을 유지하세요.",
            lore: "세계관 설정",
        },
        createdAt: FIXTURE_ISO_TIME,
        updatedAt: FIXTURE_ISO_TIME,
        ...overrides,
    };
}

/**
 * Builds the input `promptTemplateStore.create()` takes.
 * @param overrides - Fields to set on top of the fixture.
 * @returns A template draft.
 */
export function createTestPromptTemplateDraft(
    overrides: Partial<PromptTemplateDraft> = {}
): PromptTemplateDraft {
    return omit(createTestPromptTemplate(overrides), ["id", "createdAt", "updatedAt"]);
}

/**
 * Replaces the templates in the real store: deletes every saved one, then creates the given ones.
 * The store assigns new ids and timestamps, so only the draft fields of `templates` are used.
 * @param templates - Templates to create, as overrides of the fixture.
 */
export async function resetPromptTemplates(...templates: Partial<PromptTemplate>[]): Promise<void> {
    // Imported lazily: loading the module creates the singleton store, which tests with their own store do not want.
    const { promptTemplateStore } =
        await import("@/features/promptTemplate/stores/promptTemplateStore.svelte");
    await promptTemplateStore.initPromise;
    for (const id of promptTemplateStore.templates.map((template) => template.id)) {
        await promptTemplateStore.delete(id);
    }
    for (const template of templates) {
        await promptTemplateStore.create(createTestPromptTemplateDraft(template));
    }
}
