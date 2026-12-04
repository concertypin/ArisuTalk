/// <reference types="vitest/config" />
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteDevtools } from "@sveltejs/vite-devtools-svelte";
import { type PluginOption, type UserConfig, defineConfig } from "vite";
import { testConfig } from "./scripts/testConfig";
import path from "path";

type Presence<T> = T extends undefined ? never : T;

const paths: Presence<UserConfig["resolve"]>["alias"] = {
    "@": path.resolve(__dirname, "src"),
    "@worker": path.resolve(__dirname, "worker"),
    "@test": path.resolve(__dirname, "test"),
    "@common": path.resolve(__dirname, "common"),
};

export default defineConfig(async (ctx) => {
    const mode = ctx.mode;
    const plugin: PluginOption[] = [
        svelte({
            compilerOptions: {
                dev: mode !== "production",
            },
        }),
    ];
    // Svelte DevTools (component tree, reactivity, and the click-to-source inspector) run inside
    // Vite DevTools. Dev server only: Vitest also loads this config in serve mode, so skip it there.
    const useDevtools = mode !== "production" && !process.env.VITEST;
    if (useDevtools) plugin.unshift(svelteDevtools());
    /*
    // Requirements for vite's env
    // oxlint-disable-next-line typescript/no-explicit-any
    const env = loadEnv(mode, process.cwd(), "") as Record<string, any>;
    */

    const define: Record<string, string> = {};
    const baseConfig: UserConfig = {
        devtools: useDevtools ? { apply: "serve" } : undefined,
        optimizeDeps: {
            include: [
                "cbor-x",
                "phosphor-svelte/lib/*",
                // Dev-only tool imported lazily by App.svelte; pre-bundle it so the dev server does not reload on first use
                "sv-agentation",
            ],
            rolldownOptions: {
                checks: {
                    bundlerTimings: false,
                },
            },
        },
        resolve: {
            alias: paths,
        },
        server: {
            sourcemapIgnoreList(absSourcePath) {
                if (absSourcePath.includes("node_modules")) return true;
                if (absSourcePath.includes(".pnpm")) return true;
                if (absSourcePath.includes("@vite")) return true;
                return false;
            },
            headers: {
                // COOP/COEP, for better Performance.now() resolution
                "Cross-Origin-Embedder-Policy": "require-corp",
                "Cross-Origin-Opener-Policy": "same-origin",
            },
            open: false,
            watch: {
                // Coverage reports are written into the watched root while Vitest shuts down. chokidar then
                // adds fs watchers for those new files after the server is closed, which keeps the process alive.
                ignored: ["**/coverage/**"],
            },
            allowedHosts: process.env.npm_lifecycle_event?.includes("dev") ? true : undefined,
        },
        define,
        build: {
            outDir: "dist",
            sourcemap: true,
            chunkSizeWarningLimit: 600,
            rolldownOptions: {
                checks: {
                    circularDependency: true,
                    bundlerTimings: false,
                },
                output: {
                    sourcemapIgnoreList(relativeSourcePath: string) {
                        if (relativeSourcePath.includes("node_modules")) return true;
                        if (relativeSourcePath.includes(".pnpm")) return true;
                        return false;
                    },
                },
            },
        },
        worker: {
            format: "es",
        },
        clearScreen: false,
        publicDir: "static",
        plugins: plugin,
        test: testConfig,
    };
    return baseConfig;
});
