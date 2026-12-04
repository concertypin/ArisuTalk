import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { within } from "@testing-library/svelte";
import type { SanitizerConfigDictionary } from "@/lib/types/sanitizer";
import { MARKDOWN_SANITIZER } from "@/lib/utils/markdownSanitizer";
import { parseMarkdown } from "@/lib/utils/markdown";
import {
    callSetHTML,
    hasNativeSetHTML,
    installNativeSetHTML,
    installPolyfilledSetHTML,
} from "@test/utils/setHTML";

/** Holds the elements the tests render into, while this file runs. */
const container = document.createElement("div");
beforeAll(() => {
    document.body.append(container);
    return () => container.remove();
});

/** Runs `html` through `setHTML` and returns the element that received it. */
function renderSanitized(html: string, sanitizer: SanitizerConfigDictionary = MARKDOWN_SANITIZER) {
    const host = document.createElement("div");
    container.append(host);
    callSetHTML(host, html, { sanitizer });
    return host;
}

// The same expectations run on the polyfill and on the native sanitizer, so the two stay in
// agreement. Each group swaps `Element.prototype.setHTML` once, before its tests. The test bodies
// are synchronous and render into their own element, so they can run concurrently.
describe.concurrent.each<{
    name: string;
    install: () => (() => void) | Promise<() => void>;
    supported: boolean;
}>([
    { name: "polyfilled", install: installPolyfilledSetHTML, supported: true },
    { name: "native", install: installNativeSetHTML, supported: hasNativeSetHTML },
])("markdown allowlist on the $name setHTML", ({ install, supported }) => {
    beforeAll(async () => (supported ? await install() : undefined));
    beforeEach(({ skip }) => {
        if (!supported) skip("this environment has no native setHTML");
    });

    it("keeps an image with its src, alt and title", () => {
        const host = renderSanitized(`<img src="/a.png" alt="a cat" title="Tom">`);

        const image = within(host).getByRole("img", { name: "a cat" });

        expect(image).toHaveAttribute("src", "/a.png");
        expect(image).toHaveAttribute("title", "Tom");
    });

    it("keeps blob: and data: image URLs", () => {
        const blobUrl = "blob:https://arisutalk.test/0b1c9a52";
        const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
        const host = renderSanitized(
            `<img src="${blobUrl}" alt="blob"><img src="${dataUrl}" alt="data">`
        );

        const root = within(host);

        expect(root.getByRole("img", { name: "blob" })).toHaveAttribute("src", blobUrl);
        expect(root.getByRole("img", { name: "data" })).toHaveAttribute("src", dataUrl);
    });

    it("keeps task-list checkboxes with their checked and disabled state", () => {
        const host = renderSanitized(
            `<ul><li><input checked="" disabled="" type="checkbox"> done</li>` +
                `<li><input disabled="" type="checkbox"> todo</li></ul>`
        );

        const [firstBox, lastBox] = within(host).getAllByRole("checkbox");

        expect(firstBox).toBeChecked();
        expect(firstBox).toBeDisabled();
        expect(lastBox).not.toBeChecked();
        expect(lastBox).toBeDisabled();
    });

    it("keeps link, list-start and table-alignment attributes", () => {
        const host = renderSanitized(
            `<a href="https://example.com" title="Example">site</a>` +
                `<ol start="3"><li>three</li></ol>` +
                `<table><tbody><tr><td align="right">cell</td></tr></tbody></table>`
        );

        const root = within(host);

        expect(root.getByRole("link", { name: "site" })).toHaveAttribute(
            "href",
            "https://example.com"
        );
        expect(root.getByRole("list")).toHaveAttribute("start", "3");
        expect(root.getByRole("cell")).toHaveAttribute("align", "right");
    });

    it("drops class and style, so untrusted text cannot borrow the app's styling", () => {
        const host = renderSanitized(
            `<p class="fixed inset-0 z-50 bg-base-100" style="position:fixed">overlay</p>` +
                `<img src="/a.png" alt="pic" class="fixed" style="width:9999px">`
        );

        const root = within(host);
        const paragraph = root.getByText("overlay");
        const image = root.getByRole("img", { name: "pic" });

        expect(paragraph).not.toHaveAttribute("class");
        expect(paragraph).not.toHaveAttribute("style");
        expect(image).not.toHaveAttribute("class");
        expect(image).not.toHaveAttribute("style");
    });

    it("keeps an attribute only on the elements that list it", () => {
        const host = renderSanitized(
            `<a href="https://example.com" src="/a.png">link</a>` +
                `<p href="https://example.com" align="left">para</p>` +
                `<img src="/a.png" alt="pic" href="https://example.com">`
        );

        const root = within(host);
        const link = root.getByRole("link", { name: "link" });
        const paragraph = root.getByText("para");
        const image = root.getByRole("img", { name: "pic" });

        expect(link).toHaveAttribute("href");
        expect(link).not.toHaveAttribute("src");
        expect(paragraph).not.toHaveAttribute("href");
        expect(paragraph).not.toHaveAttribute("align");
        expect(image).toHaveAttribute("src");
        expect(image).not.toHaveAttribute("href");
    });

    it("removes elements that are not on the list together with their content", () => {
        const host = renderSanitized(
            `<p>kept</p><form action="/steal"><button>send</button></form>` +
                `<style>body { display: none }</style><iframe src="/frame"></iframe>`
        );

        expect(host.innerHTML).toBe("<p>kept</p>");
    });

    it("removes data attributes and comments", () => {
        const host = renderSanitized(`<p data-role="admin">text<!-- secret --></p>`);

        expect(within(host).getByText("text")).not.toHaveAttribute("data-role");
        expect(host.innerHTML).not.toContain("secret");
    });

    it("removes scripts, event handlers and javascript: URLs even when listed", () => {
        const permissive = {
            elements: ["script", "iframe", "img", { name: "a", attributes: ["href"] }],
            attributes: ["src", "alt", "onerror", "onclick"],
        } satisfies SanitizerConfigDictionary;
        const host = renderSanitized(
            `<img src="/a.png" alt="pic" onerror="window.__xss = 1" onclick="window.__xss = 2">` +
                `<script>window.__xss = 3</script><iframe src="/frame"></iframe>` +
                `<a href="javascript:window.__xss = 4">link</a>`,
            permissive
        );

        const root = within(host);
        const image = root.getByRole("img", { name: "pic" });

        expect(image).toHaveAttribute("src");
        expect(image).not.toHaveAttribute("onerror");
        expect(image).not.toHaveAttribute("onclick");
        expect(root.getByText("link")).not.toHaveAttribute("href");
        expect(host.innerHTML).not.toMatch(/script|iframe/);
    });

    describe("with parseMarkdown output", () => {
        it("keeps the link and the image", () => {
            const host = renderSanitized(
                parseMarkdown("[site](https://example.com) ![a cat](/a.png)")
            );

            const root = within(host);

            expect(root.getByRole("link", { name: "site" })).toHaveAttribute(
                "href",
                "https://example.com"
            );
            expect(root.getByRole("img", { name: "a cat" })).toHaveAttribute("src", "/a.png");
        });

        it("keeps the task-list checkboxes", () => {
            const host = renderSanitized(parseMarkdown("- [x] done\n- [ ] todo"));

            const [firstBox, lastBox] = within(host).getAllByRole("checkbox");

            expect(firstBox).toBeChecked();
            expect(lastBox).not.toBeChecked();
        });

        it("keeps the table column alignment", () => {
            const host = renderSanitized(parseMarkdown("| a | b |\n|:--|--:|\n| 1 | 2 |"));

            const root = within(host);

            expect(root.getByRole("cell", { name: "1" })).toHaveAttribute("align", "left");
            expect(root.getByRole("cell", { name: "2" })).toHaveAttribute("align", "right");
        });

        it("keeps headings and strikethrough", () => {
            const host = renderSanitized(parseMarkdown("# Title\n\n~~gone~~"));

            const root = within(host);

            expect(root.getByRole("heading", { name: "Title" })).toBeVisible();
            expect(root.getByRole("deletion")).toHaveTextContent("gone");
        });

        it("shows an unknown tag as text instead of swallowing it", () => {
            const host = renderSanitized(parseMarkdown("<thinking>plan</thinking>"));

            expect(within(host).getByText("<thinking>plan</thinking>")).toBeVisible();
        });

        it("shows generic type arguments as text", () => {
            const host = renderSanitized(
                parseMarkdown("A `Vec<T>` holds items, and so does Vec<T>.")
            );

            expect(within(host).getByText(/and so does Vec<T>./)).toBeVisible();
        });
    });
});
