/**
 * @fileoverview Helper for tests of components that ask the user to confirm with `window.confirm`.
 */
import { onTestFinished, vi, type Mock } from "vitest";

/**
 * Makes `window.confirm` return `answer` for the current test.
 * `test/setup.ts` bans native dialogs, so a test that expects one must opt in; the spy is removed
 * when the test finishes, which puts the banning stub back.
 * @param answer - What the user "clicked": `true` for OK, `false` for Cancel.
 * @returns The spy, to assert the confirmation message.
 */
export function stubConfirm(answer: boolean): Mock<typeof window.confirm> {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(answer);
    onTestFinished(() => confirm.mockRestore());
    return confirm;
}
