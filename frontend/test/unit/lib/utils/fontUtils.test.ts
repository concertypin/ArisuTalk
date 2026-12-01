import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SUPPORTED_FONTS, loadFont } from "@/lib/utils/fontUtils";
import { strictMock } from "@test/utils/strictObject";

describe("Font Utilities", () => {
    it("offers the system fonts and the Google fonts the font setting lists", () => {
        const valuesOf = (type: "system" | "google") =>
            SUPPORTED_FONTS.filter((font) => font.type === type).map((font) => font.value);

        expect(valuesOf("system")).toEqual(
            expect.arrayContaining(["system-ui", "monospace", "serif", "sans-serif"])
        );
        expect(valuesOf("google")).toEqual(
            expect.arrayContaining(["Noto Sans KR", "Roboto", "Open Sans", "Lato", "Montserrat"])
        );
    });

    describe("loadFont", () => {
        const mockHead = {
            appendChild: vi.fn(),
        };
        // Use a standalone mock function to avoid the deprecated createElement type
        const mockCreateElement = vi.fn<() => { id: string; rel: string; href: string }>(() => ({
            id: "",
            rel: "",
            href: "",
        }));
        const mockElements: Map<string, { id: string }> = new Map();

        beforeEach(() => {
            mockCreateElement.mockClear();
            vi.stubGlobal("document", {
                head: mockHead,
                getElementById: vi.fn((id: string) => mockElements.get(id) ?? null),
                createElement: mockCreateElement,
            });
            mockHead.appendChild.mockClear();
            mockElements.clear();
        });

        afterEach(() => {
            vi.unstubAllGlobals();
        });

        it("does nothing for system fonts", () => {
            loadFont("system-ui");
            expect(mockCreateElement.mock.calls).toHaveLength(0);
        });

        it("does nothing for unsupported fonts", () => {
            loadFont("Unknown Font");
            expect(mockCreateElement.mock.calls).toHaveLength(0);
        });

        it("creates a link element for Google fonts", () => {
            loadFont("Roboto");
            expect(mockCreateElement).toHaveBeenCalledWith("link");
        });

        it("sets correct attributes on the link element", () => {
            const mockLink = { id: "", rel: "", href: "" };
            mockCreateElement.mockReturnValue(mockLink);

            loadFont("Roboto");

            expect(mockLink.id).toBe("font-roboto");
            expect(mockLink.rel).toBe("stylesheet");
            expect(mockLink.href).toContain("fonts.googleapis.com");
            expect(mockLink.href).toContain("family=Roboto");
        });

        it("generates correct font ID with hyphens", () => {
            const mockLink = { id: "", rel: "", href: "" };
            mockCreateElement.mockReturnValue(mockLink);

            loadFont("Noto Sans KR");

            expect(mockLink.id).toBe("font-noto-sans-kr");
        });

        it("generates correct href with plus signs for spaces", () => {
            const mockLink = { id: "", rel: "", href: "" };
            mockCreateElement.mockReturnValue(mockLink);

            loadFont("Open Sans");

            expect(mockLink.href).toContain("family=Open+Sans");
        });

        it("includes font weights in href", () => {
            const mockLink = { id: "", rel: "", href: "" };
            mockCreateElement.mockReturnValue(mockLink);

            loadFont("Poppins");

            expect(mockLink.href).toContain("wght@300;400;500;700");
        });

        it("appends the link to document.head", () => {
            const mockLink = strictMock<HTMLLinkElement>({ id: "", rel: "", href: "" });
            mockCreateElement.mockReturnValue(mockLink);

            loadFont("Roboto");

            expect(mockHead.appendChild).toHaveBeenCalledWith(mockLink);
        });

        it("does not load a font that is already loaded", () => {
            mockElements.set("font-roboto", { id: "font-roboto" });
            loadFont("Roboto");

            expect(mockCreateElement).not.toHaveBeenCalled();
        });
    });
});
