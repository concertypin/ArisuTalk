import { toastStore } from "@/lib/stores/toast.svelte";

/** Removes every toast and its pending timer, so tests do not leak into each other. */
export function clearToasts(): void {
    for (const id of toastStore.toasts.map((toast) => toast.id)) toastStore.dismiss(id);
}
