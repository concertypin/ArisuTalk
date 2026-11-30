/**
 * @fileoverview The rule that decides whether script source is a function body or an expression.
 */
import { describe, it, expect } from "vitest";
import { toScriptFunctionBody } from "@worker/scripting/scriptBody";

describe.concurrent("toScriptFunctionBody", () => {
    it("returns the value of a bare expression", () => {
        expect(toScriptFunctionBody("21 + 21")).toBe("return (21 + 21);");
    });

    it("keeps code with a statement as the function body", () => {
        const code = "const a = 1; return a + 1";
        expect(toScriptFunctionBody(code)).toBe(code);
    });

    it("keeps code that starts with return, even without a semicolon", () => {
        expect(toScriptFunctionBody("  return 42")).toBe("  return 42");
    });

    it("treats a semicolon anywhere, even inside a string, as a statement", () => {
        const code = "'a;b'";
        expect(toScriptFunctionBody(code)).toBe(code);
    });
});
