/**
 * Debounced filesystem watch for project-rules cache invalidation.
 * @module @firefly0621/dsh-always-apply
 */
/** Options for {@link RulesRootWatcher}. */
export interface RulesRootWatchOptions {
    /** Watcher debounce window in milliseconds before invalidation. Default 100. */
    readonly debounceMs?: number;
    /** Called after the debounce window when a watched root changes. */
    readonly onInvalidate: (rulesRoot: string) => void;
    /** Optional warning sink for watch setup or runtime errors. */
    readonly onWarning?: (message: string) => void;
}
/**
 * Watch one or more rules roots and debounce cache invalidation on external edits.
 */
export declare class RulesRootWatcher {
    #private;
    /**
     * @param options - debounce window, invalidation callback, and optional warnings.
     */
    constructor(options: RulesRootWatchOptions);
    /**
     * Start watching `rulesRoot` when it is not already watched.
     * @param rulesRoot - absolute rules directory.
     */
    ensure(rulesRoot: string): void;
    /**
     * Debounce invalidation for one rules root (exposed for tests).
     * @param rulesRoot - absolute rules directory.
     */
    scheduleInvalidate(rulesRoot: string): void;
    /** Close every watcher and cancel pending debounced invalidations. */
    dispose(): void;
}
//# sourceMappingURL=watch.d.ts.map