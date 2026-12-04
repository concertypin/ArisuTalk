/**
 * @fileoverview Magic Pattern Parser.
 *
 * Magic patterns are pieces of JavaScript inside prompt text, written as
 * {| code |}. They run in the scripting worker's sandbox, which gives them
 * `character`, `persona`, `chat` and the aliases `char` (character name) and
 * `user` (persona name). See docs/magic_pattern.md.
 *
 * @example
 * ```typescript
 * const result = await parseMagicPatterns(
 *   "Hello {| return character.name |}!",
 *   { character, persona, chat }
 * );
 * // Returns "Hello CharacterName!"
 * ```
 */

import type { Character } from "@arisutalk/character-spec/v0/Character";
import type { Message } from "@arisutalk/character-spec/v0/Character/Message";
import { Logger } from "@common/logger/Logger";
import { getScriptingWorker } from "@/lib/workers/workerClient";

/**
 * Context provided to magic pattern scripts.
 */
export type MagicPatternContext = {
    /** The character being chatted with. */
    character: Character;
    /** The user's persona. */
    persona: {
        name: string;
        description?: string;
    };
    /**
     * Access chat history. Index 0 is always the newest message; see docs/magic_pattern.md.
     * @param a - Start index (inclusive). 0 = newest, 1 = second newest; -1 = oldest, -2 = second oldest.
     * @param b - End index (inclusive), same indexing as `a`. Out-of-range indexes are clamped.
     * @returns The messages from `a` to `b`, in that order: `chat(0, 2)` is newest first, `chat(2, 0)` oldest first.
     */
    chat: (a: number, b: number) => Message[];
};

/**
 * A JSON-safe representation of a chat message for sandbox injection.
 */
interface SerializedMessage {
    id: string;
    role: string;
    content: string;
    timestamp?: number;
}

/** Regex matching the opening of a magic pattern (for quick pre-check). */
const TEST_REGEX = /\{\|[\s\S]*?\|\}/;

/** Global regex for extracting and iterating all magic patterns. */
const EXEC_REGEX = /\{\|([\s\S]*?)\|\}/g;

/**
 * Builds the JavaScript source that runs inside the sandbox.
 * Injects `character`, `persona`, `char`, `user` and `chat` as local variables
 * before the user's pattern code.
 */
function buildSandboxCode(
    code: string,
    character: Character,
    persona: MagicPatternContext["persona"],
    messages: SerializedMessage[]
): string {
    const characterJson = JSON.stringify(character);
    const personaJson = JSON.stringify(persona);
    const messagesJson = JSON.stringify(messages);

    return [
        `"use strict";`,
        `const character = ${characterJson};`,
        `const persona = ${personaJson};`,
        `const char = character.name;`,
        `const user = persona.name;`,
        `const _messages = ${messagesJson};`,
        [
            `const chat = (a, b) => {`,
            `  const len = _messages.length;`,
            `  if (len === 0) return [];`,
            `  // 0 = newest, 1 = second newest; -1 = oldest, -2 = second oldest. Clamped to the history.`,
            `  const pos = (i) => Math.min(len - 1, Math.max(0, i < 0 ? -i - 1 : len - 1 - i));`,
            `  const from = pos(a);`,
            `  const to = pos(b);`,
            `  return from > to ? _messages.slice(to, from + 1).reverse() : _messages.slice(from, to + 1);`,
            `};`,
        ].join("\n"),
        code,
    ].join("\n");
}

/**
 * Parses and executes magic patterns in text.
 *
 * Each {| code |} runs as a function body, so it must `return` the value to
 * insert; without a `return` the pattern becomes an empty string.
 *
 * @param text - The text containing magic patterns.
 * @param context - Context available to pattern scripts.
 * @returns The text with all patterns replaced by their evaluated results.
 *
 * When a pattern fails (script error, worker unavailable) the original pattern
 * text is kept in the output and the error is logged.
 */
export async function parseMagicPatterns(
    text: string,
    context: MagicPatternContext
): Promise<string> {
    // Fast path: no patterns present
    if (!TEST_REGEX.test(text)) {
        return text;
    }

    const { character, persona, chat } = context;

    // Pre-fetch all available messages so the sandbox chat() function can
    // operate on a frozen snapshot without needing cross-realm callbacks.
    // chat(-1, 0) is the whole history oldest first, the order _messages expects.
    const allMessages = chat(-1, 0);

    const serializedMessages: SerializedMessage[] = allMessages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: typeof msg.content?.data === "string" ? msg.content.data : "",
        timestamp: msg.timestamp,
    }));

    // Acquire the scripting worker (cached singleton).
    let worker: Awaited<ReturnType<typeof getScriptingWorker>>;
    try {
        worker = await getScriptingWorker();
    } catch (err) {
        Logger.error(`[MagicPattern] Failed to acquire scripting worker: ${String(err)}`);
        return text;
    }

    // Process patterns sequentially — each pattern may return a different
    // value and order must be preserved.
    const parts: string[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    EXEC_REGEX.lastIndex = 0;

    while ((match = EXEC_REGEX.exec(text)) !== null) {
        // Text segment before this match
        parts.push(text.slice(lastIndex, match.index));

        const fullMatch = match[0];
        const code = match[1].trim();
        lastIndex = match.index + fullMatch.length;

        if (!code) {
            parts.push(fullMatch);
            continue;
        }

        const wrappedCode = buildSandboxCode(code, character, persona, serializedMessages);

        try {
            const execResult = await worker.execute(wrappedCode, {
                characterId: character.id,
                timeout: 5000,
            });

            if (execResult.error) {
                Logger.error(`[MagicPattern] Script error in "${fullMatch}": ${execResult.error}`);
                parts.push(fullMatch);
            } else {
                const raw = execResult.result;
                let display: string;
                // The sandbox hands back a missing return value as null, not undefined.
                if (raw === undefined || raw === null) {
                    display = "";
                } else if (typeof raw === "object") {
                    display = JSON.stringify(raw);
                } else {
                    // oxlint-disable-next-line typescript/no-base-to-string -- guarded by typeof checks above
                    display = String(raw);
                }
                parts.push(display);
            }
        } catch (err) {
            Logger.error(`[MagicPattern] Execution error: ${String(err)}`);
            parts.push(fullMatch);
        }
    }

    // Remaining text after the last pattern
    parts.push(text.slice(lastIndex));

    return parts.join("");
}

export default parseMagicPatterns;
