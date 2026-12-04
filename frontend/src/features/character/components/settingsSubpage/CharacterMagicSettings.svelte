<script lang="ts">
    /**
     * @component CharacterMagicSettings
     * Magic Pattern preview and testing panel.
     *
     * Allows testing {| javascript code |} patterns against the current
     * character and persona context without leaving the settings modal.
     */
    import type { Message } from "@arisutalk/character-spec/v0/Character/Message";
    import { parseMagicPatterns } from "@/lib/parsers/magicPatternParser";
    import Play from "phosphor-svelte/lib/PlayIcon";
    import Warning from "phosphor-svelte/lib/WarningIcon";
    import CharacterSettings from "@/features/character/components/settingsSubpage/CharacterSettings.svelte";

    import type { TContext, TProps } from "@/features/character/components/settingsSubpage/types";

    let { context }: TProps<TContext> = $props();

    let { getCharacter } = $derived(context());

    let character = $derived(getCharacter());

    let testInput = $state("Hello {| return character.name |}!");
    let testOutput = $state("");
    let testError = $state("");
    let isTesting = $state(false);

    const examples = [
        { label: "Character name", code: "{| return char |}" },
        { label: "Character description", code: "{| return character.description |}" },
        { label: "Persona name", code: "{| return user |}" },
        { label: "Expression (math)", code: "The answer is {| return 21 + 21 |}." },
    ] as const;

    const syntaxReference = [
        { pattern: "{| return char |}", result: "The character's name (same as character.name)" },
        { pattern: "{| return character.description |}", result: "The character's description" },
        { pattern: "{| return user |}", result: "The persona's name (same as persona.name)" },
        { pattern: "{| return chat(0, 0)[0]?.content |}", result: "The newest message" },
        { pattern: "{| return 21 + 21 |}", result: "42" },
        { pattern: "{| 21 + 21 |}", result: "Empty: without return nothing is inserted" },
    ] as const;

    const inputPlaceholder = "Enter text with {| return … |} patterns";

    async function runTest() {
        isTesting = true;
        testError = "";
        testOutput = "";

        try {
            const chat = (_a: number, _b: number): Message[] => [];
            const result = await parseMagicPatterns(testInput, {
                character,
                persona: {
                    name: "User",
                    description: "",
                },
                chat,
            });
            testOutput = result;
        } catch (err) {
            testError = String(err);
            testOutput = "";
        } finally {
            isTesting = false;
        }
    }

    function applyExample(code: string) {
        testInput = code;
    }
</script>

<CharacterSettings subpageName="Magic Patterns">
    <div class="alert bg-base-200/70 border border-base-300/50">
        <Warning size={20} class="shrink-0 text-warning" />
        <div class="text-sm space-y-1">
            <p>
                Magic patterns put JavaScript in prompt text as <code class="kbd kbd-xs"
                    >&lcub;| code |&rcub;</code
                >. A pattern must <code class="kbd kbd-xs">return</code> the value to insert.
            </p>
            <p>
                Available: <code class="kbd kbd-xs">character</code>,
                <code class="kbd kbd-xs">char</code>,
                <code class="kbd kbd-xs">persona</code>,
                <code class="kbd kbd-xs">user</code>,
                <code class="kbd kbd-xs">chat(a, b)</code>,
                <code class="kbd kbd-xs">storage</code>
            </p>
        </div>
    </div>

    <!-- Examples -->
    <fieldset class="fieldset">
        <legend class="fieldset-legend text-sm font-medium">Quick Examples</legend>
        <div class="flex flex-wrap gap-2">
            {#each examples as example (example.label)}
                <button
                    class="btn btn-outline btn-xs"
                    onclick={() => applyExample(example.code)}
                    aria-label="Apply example: {example.label}"
                >
                    {example.label}
                </button>
            {/each}
        </div>
    </fieldset>

    <!-- Test Editor -->
    <fieldset class="fieldset">
        <legend class="fieldset-legend text-sm font-medium">Test Pattern</legend>
        <textarea
            class="textarea textarea-bordered h-24 w-full font-mono text-sm"
            bind:value={testInput}
            placeholder={inputPlaceholder}
        ></textarea>
        <p class="label text-xs">
            The test has no chat history, so chat() is empty, and user is always "User".
        </p>
    </fieldset>

    <!-- Run Button -->
    <div class="flex items-center gap-2">
        <button
            class="btn btn-primary"
            onclick={runTest}
            disabled={isTesting}
            aria-label="Run pattern test"
        >
            {#if isTesting}
                <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
            {:else}
                <Play size={16} aria-hidden="true" />
            {/if}
            Test Pattern
        </button>
    </div>

    <!-- Output -->
    {#if testError}
        <div class="alert alert-error">
            <Warning size={20} class="shrink-0" />
            <span class="text-sm font-mono">{testError}</span>
        </div>
    {/if}

    {#if testOutput}
        <fieldset class="fieldset">
            <legend class="fieldset-legend text-sm font-medium">Result</legend>
            <div class="p-3 bg-base-200/70 rounded-box border border-base-300/50 text-sm">
                {testOutput}
            </div>
        </fieldset>
    {/if}

    <!-- Documentation -->
    <details class="collapse collapse-arrow bg-base-200/50 rounded-box">
        <summary class="collapse-title text-sm font-medium">Syntax Reference</summary>
        <div class="collapse-content text-sm space-y-2">
            <p>
                Patterns run in an isolated sandbox without network access. A pattern that throws or
                takes longer than 5 seconds is left in the text unchanged.
            </p>
            <div class="overflow-x-auto">
                <table class="table table-sm">
                    <thead>
                        <tr>
                            <th>Pattern</th>
                            <th>Result</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each syntaxReference as row (row.pattern)}
                            <tr>
                                <td><code class="kbd kbd-xs">{row.pattern}</code></td>
                                <td>{row.result}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    </details>
</CharacterSettings>
