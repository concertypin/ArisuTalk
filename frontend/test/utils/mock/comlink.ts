/**
 * @fileoverview Stand-in for `comlink`, so importing a worker's `main.ts` does not call the real
 * `expose` (which needs a worker scope). Use `vi.mock("comlink", () => import("@test/utils/mock/comlink"))`.
 */
import { vi } from "vitest";

export const expose = vi.fn<() => void>();
