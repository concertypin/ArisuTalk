/**
 * Turns script source into the body of the function the sandbox runs.
 *
 * Code that contains a statement (a semicolon) or starts with `return` is used as is. Anything else
 * is treated as an expression and wrapped so its value is returned, for convenience.
 * @param code - The script source.
 * @returns The function body.
 */
export function toScriptFunctionBody(code: string): string {
    return /[;]|^\s*return\s+/.test(code) ? code : `return (${code});`;
}
