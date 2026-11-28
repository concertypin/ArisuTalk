/**
 * @fileoverview Helpers for tests that read a `ReadableStream`.
 */

/**
 * Drains a stream of bytes into one buffer, without going through the code under test.
 * @param stream - A stream whose chunks are bytes.
 * @returns Every chunk joined in order.
 */
export async function collectBytes(stream: ReadableStream): Promise<Uint8Array> {
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
