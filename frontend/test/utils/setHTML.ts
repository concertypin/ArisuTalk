import { onTestFinished, vi } from "vitest";
import { installSetHTMLPolyfill } from "@/lib/polyfills/setHTML";

/**
 * The `setHTML` property of `Element.prototype` as the browser shipped it, or `undefined` when the
 * browser has no HTML Sanitizer API. `test/setup.ts` imports this module before it installs the
 * polyfill, so the value is read while the prototype is still untouched.
 */
const nativeSetHTML =
    typeof Element === "undefined"
        ? undefined
        : Object.getOwnPropertyDescriptor(Element.prototype, "setHTML");

/** Whether the browser has the HTML Sanitizer API. */
export const hasNativeSetHTML = nativeSetHTML !== undefined;

/**
 * Sets `Element.prototype.setHTML` to `descriptor`, or removes it when `descriptor` is `undefined`.
 * Property descriptors here, not `vi.spyOn`: jsdom has no `setHTML`, and a spy needs a method to wrap.
 * @returns A function that puts the previous `setHTML` back.
 */
function replaceSetHTML(descriptor: PropertyDescriptor | undefined): () => void {
    const before = Object.getOwnPropertyDescriptor(Element.prototype, "setHTML");
    const set = (value: PropertyDescriptor | undefined) => {
        if (value) Object.defineProperty(Element.prototype, "setHTML", value);
        else Reflect.deleteProperty(Element.prototype, "setHTML");
    };
    set(descriptor);
    return () => set(before);
}

/**
 * Makes `Element.prototype.setHTML` the browser's own method. For a whole `describe`: call it in
 * `beforeAll` and return its result, so the previous state comes back after the block.
 * @returns A function that puts the previous `setHTML` back.
 * @throws {Error} When the browser has no native `setHTML`.
 */
export function installNativeSetHTML(): () => void {
    if (!nativeSetHTML) throw new Error("This browser has no native setHTML");
    return replaceSetHTML(nativeSetHTML);
}

/**
 * Makes `Element.prototype.setHTML` the polyfill. For a whole `describe`: call it in `beforeAll`
 * and return its result, so the previous state comes back after the block.
 * @returns A function that puts the previous `setHTML` back.
 */
export async function installPolyfilledSetHTML(): Promise<() => void> {
    const restore = replaceSetHTML(undefined);
    await installSetHTMLPolyfill();
    return restore;
}

/**
 * Removes `Element.prototype.setHTML` for the current test, as in a browser without the API.
 * The previous state is restored when the test finishes.
 */
export function withoutSetHTML() {
    onTestFinished(replaceSetHTML(undefined));
}

/**
 * Replaces `Element.prototype.setHTML` with a mock for the current test.
 * The previous state is restored when the test finishes.
 * @returns The mock. It writes its input as `sanitized:<html>` so the output is easy to tell apart.
 */
export function withStubbedSetHTML() {
    const setHTML = vi.fn(function (this: Element, html: string) {
        this.textContent = `sanitized:${html}`;
    });
    onTestFinished(replaceSetHTML({ configurable: true, writable: true, value: setHTML }));
    return setHTML;
}

/**
 * Makes `Element.prototype.setHTML` the polyfill for the current test.
 * The previous state is restored when the test finishes.
 */
export async function withPolyfilledSetHTML() {
    onTestFinished(await installPolyfilledSetHTML());
}

/**
 * Calls the current `setHTML` of `element`. Unlike `element.setHTML(...)`, it fails the test with
 * a clear error when `setHTML` is missing, instead of needing `?.`.
 */
export function callSetHTML(
    element: Element,
    ...args: Parameters<NonNullable<Element["setHTML"]>>
) {
    if (!element.setHTML) throw new Error("Element.prototype.setHTML is not defined");
    element.setHTML(...args);
}
