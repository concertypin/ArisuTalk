/**
 * @fileoverview Shared message fixture for tests that need a valid `Message`.
 */
import type * as z from "zod";
import { apply } from "@arisutalk/character-spec/utils";
import { MessageSchema, type Message } from "@arisutalk/character-spec/v0/Character/Message";
import { FIXTURE_TIME } from "@test/utils/fixtureTime";

/**
 * Builds a valid text message with every schema default filled in, so tests only spell out the
 * fields they care about. Each call returns a fresh object, so tests may mutate the result.
 * @param overrides - Fields to set on top of the fixture. `text` is shorthand for a text `content`.
 * @returns A schema-parsed message.
 */
export function createTestMessage(
    overrides: Partial<z.input<typeof MessageSchema>> & { text?: string } = {}
): Message {
    const { text, ...rest } = overrides;
    return apply(MessageSchema, {
        id: "msg-1",
        chatId: "chat-1",
        role: "user",
        content: { type: "text", data: text ?? "안녕하세요" },
        timestamp: FIXTURE_TIME,
        inlays: [],
        ...rest,
    });
}
