/**
 * Load and cache project rules from a `.dsh/rules` tree.
 * @module @firefly0621/dsh-always-apply
 */
import type { ParsedRule } from './types.ts';
/** Options for {@link loadRules}. */
export interface LoadRulesOptions {
    /** Optional abort signal for cooperative cancellation. */
    readonly signal?: AbortSignal;
    /** Called for each skipped invalid file (message already includes the path). */
    readonly onWarning?: (message: string) => void;
}
/**
 * Recursively load every valid `*.mdc` under `rulesRoot`, sorted by id.
 * Missing roots yield an empty list. Invalid files are skipped with {@link LoadRulesOptions.onWarning}.
 * @param rulesRoot - absolute path to the rules directory.
 * @param options - optional signal and warning sink.
 * @returns parsed rules bound to workspace-relative ids.
 */
export declare function loadRules(rulesRoot: string, options?: LoadRulesOptions): Promise<ParsedRule[]>;
/**
 * Cache of loaded rule lists keyed by absolute rules-root path.
 * Call {@link RuleCache.invalidate} after Settings write/delete or external edits
 * when filesystem watch is enabled.
 */
export declare class RuleCache {
    #private;
    /** Number of cached roots (including in-flight loads). */
    get size(): number;
    /**
     * Return the cached rule list for `rulesRoot`, loading on miss.
     * @param rulesRoot - absolute rules directory.
     * @param options - forwarded to {@link loadRules} on miss.
     * @returns parsed rules for that root.
     */
    get(rulesRoot: string, options?: LoadRulesOptions): Promise<ParsedRule[]>;
    /**
     * Drop one root's cache entry, or every entry when `rulesRoot` is omitted.
     * @param rulesRoot - absolute rules directory to drop; omit to clear all.
     */
    invalidate(rulesRoot?: string): void;
}
//# sourceMappingURL=load.d.ts.map