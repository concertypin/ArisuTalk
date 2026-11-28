/**
 * @fileoverview Stand-in for `@/lib/parsers/magicPatternParser`: the real one spins up a QuickJS web
 * worker, which unit tests do not have. Use `vi.mock("@/lib/parsers/magicPatternParser", () => import("@test/utils/mock/magicPatternParser"))`.
 */
import { vi } from "vitest";

/** Returns the text unchanged, as a parser that found no magic pattern. */
export const parseMagicPatterns = vi.fn<(text: string) => Promise<string>>(async (text) => text);
