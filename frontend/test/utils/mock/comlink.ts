/**
 * @fileoverview Stand-in for `comlink`, so importing a worker's `main.ts` does not call the real
 * `expose` (which needs a worker scope). Use `vi.mock("comlink", () => import("@test/utils/mock/comlink"))`.
 * A test that needs the rest of comlink (`transfer`, `wrap`) real uses {@link importComlinkWithoutExpose}.
 */
import { vi } from "vitest";

export const expose = vi.fn<() => void>();

/**
 * The real `comlink` with only `expose` replaced.
 * Use `vi.mock("comlink", () => importComlinkWithoutExpose())`.
 */
export async function importComlinkWithoutExpose(): Promise<typeof import("comlink")> {
    const actual = await vi.importActual<typeof import("comlink")>("comlink");
    return { ...actual, expose: vi.fn<typeof actual.expose>() };
}
