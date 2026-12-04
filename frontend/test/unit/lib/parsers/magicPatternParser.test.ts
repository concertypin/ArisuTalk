import { describe, it, expect, vi, beforeEach } from "vitest";
import { parseMagicPatterns } from "@/lib/parsers/magicPatternParser";
import { createTestMagicPatternContext } from "@test/utils/magicPattern";

// Mock the scripting worker
const mockExecute = vi.fn();
vi.mock("@/lib/workers/workerClient", () => ({
    getScriptingWorker: vi.fn(() =>
        Promise.resolve({
            execute: mockExecute,
            setLogReceiver: vi.fn(),
            terminate: vi.fn(),
            disabled: false,
        })
    ),
}));

describe("magicPatternParser", () => {
    const mockContext = createTestMagicPatternContext();

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("returns text unchanged if no patterns found", async () => {
        const input = "Hello world";
        const result = await parseMagicPatterns(input, mockContext);
        expect(result).toBe(input);
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it("evaluates pattern and replaces it with result", async () => {
        mockExecute.mockResolvedValue({
            result: "test",
            logs: [],
        });

        const input = "Hello {| return 'test' |} world";
        const result = await parseMagicPatterns(input, mockContext);

        expect(result).toBe("Hello test world");
        expect(mockExecute).toHaveBeenCalled();
    });
});

describe("magicPatternParser sandbox context", () => {
    it("hands the character to the sandbox code and its id to the worker", async () => {
        mockExecute.mockReset();
        const context = createTestMagicPatternContext();
        mockExecute.mockResolvedValue({ result: context.character.name, logs: [] });

        const result = await parseMagicPatterns("Hi {| return character.name |}", context);

        expect(result).toBe(`Hi ${context.character.name}`);
        expect(mockExecute).toHaveBeenCalledWith(
            expect.stringContaining(`const character = ${JSON.stringify(context.character)};`),
            { characterId: context.character.id, timeout: 5000 }
        );
    });
});
