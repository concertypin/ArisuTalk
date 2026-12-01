# Magic Patterns

A magic pattern is a piece of JavaScript inside prompt text, written between `{|` and `|}`. Each pattern runs every time the prompt is built, and its result replaces the pattern in the text.

```text
Hello, {| return user; |}. You are talking to {| return char; |}.
```

## Where patterns work

Patterns are evaluated in the system prompt, in these sections:

- the system prompt from Settings → Prompt,
- the character's description,
- the persona's description,
- the character's lorebook entries that are always on.

Patterns anywhere else (chat messages, the greeting, the author's note) are sent as written. In a chat without a character, every pattern is left as written.

## Writing a pattern

- The code between `{|` and `|}` runs as the body of a function, so `return` the value to insert. Without a `return`, the pattern becomes an empty string. The code can span several lines.
- A returned string or number is inserted as is; an object or array is inserted as JSON. An empty pattern (`{| |}`) is left as written.
- The code runs in strict mode. Do not declare your own `character`, `persona`, `char`, `user` or `chat`: they already exist, so the pattern fails.
- If the code throws or takes longer than 5 seconds, the pattern is left as written and the error is logged. Patterns run one after another, so slow patterns delay the message.
- There is no escape syntax. Every `{|` starts a pattern and the first `|}` after it ends one, so `|}` cannot appear inside a pattern. To write `{|` as text, build it in a pattern, e.g. `{| return "{" + "|"; |}`.

## What a pattern can use

Patterns run in an isolated JavaScript sandbox with the standard built-ins (`Math`, `JSON`, `Date`, …) and these values:

| Name | What it is |
| --- | --- |
| `character` | The character being chatted with (the full character object). |
| `char` | Shorthand for `character.name`. |
| `persona` | The user's persona: `{ name, description }`. Without an active persona, the name is `"User"`. |
| `user` | Shorthand for `persona.name`. |
| `chat(a, b)` | Messages from the chat history; see [`chat(a, b)`](#chata-b). |
| `storage` | `getItem`, `setItem`, `removeItem`, `clear`, `key` and `length`, like `sessionStorage`. Each character has its own storage, shared by that character's patterns and scripts, and it is cleared when the page reloads. Use it to pass values between patterns; there is no collision protection, so pick unique keys. |
| `console.log` | Accepted, but its output is not shown anywhere yet. |

`character` and `persona` are copies: changing them inside a pattern affects nothing outside it. Each pattern runs separately, so variables do not carry over from one pattern to the next. Network access is not available.

## `chat(a, b)`

Returns the messages from index `a` to index `b`, both inclusive. The history includes the message being sent.

- `0` is the newest message, `1` the second newest, and so on.
- `-1` is the oldest message, `-2` the second oldest, and so on.
- The result starts at the message `a` points to and ends at the one `b` points to. Compare the messages, not the numbers: `chat(0, 2)` is newest first, while `chat(-1, 0)` is the whole history oldest first.
- Indexes past either end are clamped to the history.

Each message has `id`, `role`, `content` (the text; empty for non-text content) and, when known, `timestamp`.

<details>
<summary>Examples, for a history <code>m1</code> (oldest) … <code>m5</code> (newest)</summary>

| Call | Result |
| --- | --- |
| `chat(0, 0)` | `[m5]` (the newest message) |
| `chat(0, 2)` | `[m5, m4, m3]` (newest first) |
| `chat(2, 0)` | `[m3, m4, m5]` (oldest first) |
| `chat(-1, -2)` | `[m1, m2]` |
| `chat(-1, 0)` | `[m1, m2, m3, m4, m5]` (the whole history, oldest first) |
| `chat(0, 99)` | `[m5, m4, m3, m2, m1]` |

</details>
