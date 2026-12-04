import { describe, it, expect } from "vitest";
import CheckIcon from "phosphor-svelte/lib/CheckIcon";
import GearIcon from "phosphor-svelte/lib/GearIcon";
import PlaceholderIcon from "phosphor-svelte/lib/PlaceholderIcon";
import { preload } from "@/components/dialog/settingsPreload";
import { parseMarkdown } from "@/lib/utils/markdown";

/** Preloads one markdown template and returns the HTML of its page. */
function preloadMarkdownHtml(text: string): string {
    const { tabList, pageMap } = preload([{ type: "markdown", text }]);
    const page = pageMap[tabList[0].id];
    if (page.type !== "markdown") throw new Error("markdown page expected");
    return page.html;
}

describe.concurrent("settings dialog preload", () => {
    it("returns empty collections for no templates", () => {
        expect(preload([])).toEqual({ tabList: [], pageMap: {} });
    });

    it("gives every tab a unique id and keeps the template order", () => {
        const { tabList } = preload([
            { type: "markdown", text: "# 하나", label: "하나" },
            { type: "markdown", text: "# 둘", label: "둘" },
            { type: "markdown", text: "# 셋", label: "셋" },
        ]);

        expect(tabList.map((tab) => tab.label)).toEqual(["하나", "둘", "셋"]);
        expect(new Set(tabList.map((tab) => tab.id)).size).toBe(3);
    });

    it("keys each page by the id of its tab", () => {
        const { tabList, pageMap } = preload([
            { type: "markdown", text: "# 하나" },
            { type: "markdown", text: "# 둘" },
        ]);

        expect(Object.keys(pageMap).sort()).toEqual(tabList.map((tab) => tab.id).sort());
    });

    it("keeps the given component for component and static pages", () => {
        const { tabList, pageMap } = preload([
            { type: "component", component: CheckIcon },
            { type: "static", component: GearIcon },
        ]);

        expect(pageMap[tabList[0].id]).toEqual({ type: "component", component: CheckIcon });
        expect(pageMap[tabList[1].id]).toEqual({ type: "static", component: GearIcon });
    });

    it("compiles markdown pages with the shared markdown module", () => {
        const text = "<thinking>x</thinking> ~~y~~";

        expect(preloadMarkdownHtml(text)).toBe(parseMarkdown(text));
    });

    it("gives tabs the given label and icon, or the placeholder defaults", () => {
        const { tabList } = preload([
            { type: "markdown", text: "# A", label: "First", icon: GearIcon },
            { type: "markdown", text: "# B" },
        ]);

        expect(tabList.map((tab) => tab.label)).toEqual(["First", "Untitled"]);
        expect(tabList.map((tab) => tab.icon)).toEqual([GearIcon, PlaceholderIcon]);
    });
});
