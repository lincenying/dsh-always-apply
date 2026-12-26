/**
 * Debounced filesystem watch for project-rules cache invalidation.
 * @module @firefly0621/dsh-always-apply
 */
import { watch } from 'node:fs';
/**
 * Watch one or more rules roots and debounce cache invalidation on external edits.
 */
export class RulesRootWatcher {
    #debounceMs;
    #onInvalidate;
    #onWarning;
    #watchers = new Map();
    #timers = new Map();
    #disposed = false;
    /**
     * @param options - debounce window, invalidation callback, and optional warnings.
     */
    constructor(options) {
        this.#debounceMs = options.debounceMs ?? 100;
        this.#onInvalidate = options.onInvalidate;
        this.#onWarning = options.onWarning;
    }
    /**
     * Start watching `rulesRoot` when it is not already watched.
     * @param rulesRoot - absolute rules directory.
     */
    ensure(rulesRoot) {
        if (this.#disposed || this.#watchers.has(rulesRoot))
            return;
        let watcher;
        try {
            watcher = watch(rulesRoot, { recursive: true }, () => {
                this.scheduleInvalidate(rulesRoot);
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.#onWarning?.(`rules: cannot watch ${rulesRoot} (${message})`);
            return;
        }
        watcher.on('error', (error) => {
            const message = error instanceof Error ? error.message : String(error);
            this.#onWarning?.(`rules: watcher error on ${rulesRoot} (${message})`);
        });
        this.#watchers.set(rulesRoot, watcher);
    }
    /**
     * Debounce invalidation for one rules root (exposed for tests).
     * @param rulesRoot - absolute rules directory.
     */
    scheduleInvalidate(rulesRoot) {
        if (this.#disposed)
            return;
        const existing = this.#timers.get(rulesRoot);
        if (existing !== undefined)
            clearTimeout(existing);
        const timer = setTimeout(() => {
            this.#timers.delete(rulesRoot);
            if (this.#disposed)
                return;
            this.#onInvalidate(rulesRoot);
        }, this.#debounceMs);
        this.#timers.set(rulesRoot, timer);
    }
    /** Close every watcher and cancel pending debounced invalidations. */
    dispose() {
        this.#disposed = true;
        for (const timer of this.#timers.values())
            clearTimeout(timer);
        this.#timers.clear();
        for (const watcher of this.#watchers.values())
            watcher.close();
        this.#watchers.clear();
    }
}
//# sourceMappingURL=watch.js.map