// @vitest-environment jsdom
/**
 * @fileoverview Magic patterns evaluated by the real scripting worker (QuickJS through
 * define-function), called directly as `test/workers/scripting.test.ts` does. Only the Comlink
 * wrapper and the worker getter are replaced, so the generated source runs in the real sandbox.
 */
import { describe, it, expect, vi } from "vitest";
import { parseMagicPatterns, type MagicPatternContext } from "@/lib/parsers/magicPatternParser";
import { mockScriptingWorker } from "@test/utils/mockWorkerApi";
import { createTestMessage } from "@test/utils/message";
import { createTestCharacter } from "@test/utils/character";
import { createTestMagicPatternContext } from "@test/utils/magicPattern";

vi.mock("comlink", () => import("@test/utils/mock/comlink"));
// The getter hands out the real worker api, so no test has to configure a shared mock.
vi.mock("@/lib/workers/workerClient", async () => {
    const { api } = await import("@worker/scripting/main");
    return { getScriptingWorker: async () => mockScriptingWorker(api.execute) };
});

const history = [
    createTestMessage({ id: "m1", text: "안녕하세요", timestamp: 1 }),
    createTestMessage({ id: "m2", text: "반가워요", role: "assistant", timestamp: 2 }),
];

/** The shared context fixture, with the history above as its chat. */
function makeContext(overrides: Partial<MagicPatternContext> = {}): MagicPatternContext {
    return createTestMagicPatternContext({
        chat: (a, b) => (a < 0 && b >= 0 ? history : []),
        ...overrides,
    });
}

// Not concurrent: overlapping `execute` calls of the real worker leak results into each other (a thrown
// error showed up in the output of another test), so these tests must run one after another.
describe("parseMagicPatterns through the real scripting worker", () => {
    it("exposes character, persona and the newest message to the pattern", async () => {
        const context = makeContext();

        const out = await parseMagicPatterns(
            "{| return character.name + '/' + persona.name + '/' + chat(0, 0)[0].content |}",
            context
        );

        expect(out).toBe(`${context.character.name}/${context.persona.name}/반가워요`);
    });

    it("keeps a pattern whose script throws and still evaluates the others", async () => {
        const out = await parseMagicPatterns(
            "{| throw new Error('boom') |} {| return 'after' |}",
            makeContext()
        );

        expect(out).toBe("{| throw new Error('boom') |} after");
    });

    it("keeps hostile character data as data inside the sandbox", async () => {
        const name = "따옴표\" 작은'따옴표 `백틱` 줄\n바꿈\u2028\u2029\\ </script>";

        const out = await parseMagicPatterns(
            "{| return character.name |}",
            makeContext({ character: createTestCharacter({ name }) })
        );

        expect(out).toBe(name);
    });
});
