/**
 * Runtime shims so the rules plugin can run on the earliest DSH hosts and on
 * current releases whose session, prompt, and settings APIs have diverged.
 * @module @lincenying/dsh-always-apply
 */
/** Session face covering both `events` (early DSH) and `snapshotEvents` (later DSH). */
export interface SessionEventSource {
    readonly events?: readonly unknown[];
    snapshotEvents?: () => readonly unknown[];
}
/** Prompt registry face covering hosts with and without `getSectionOrder`. */
export interface PromptOrderSource {
    getSectionOrder?: (name: never) => number;
}
/** Settings face covering hosts with and without `configure`. */
export interface SettingsConfigureSource {
    configure?: (presentation: {
        auto?: boolean;
    }, owner?: never) => unknown;
}
/**
 * Read the current session event log across DSH versions.
 * Early hosts expose `session.events`; later hosts expose `snapshotEvents()`.
 * @param session - live session object.
 * @returns event list, or an empty list when neither face is present.
 */
export declare function readSessionEvents<T>(session: SessionEventSource): readonly T[];
/**
 * Place project rules immediately before the harness identity section.
 * Early hosts hard-code identity at `-100` and have no `getSectionOrder`.
 * @param systemPrompt - prompt registry from the current host.
 * @returns finite section order.
 */
export declare function resolveRulesSectionOrder(systemPrompt: PromptOrderSource): number;
/**
 * Whether assembled sections on this host carry `order` and are re-sorted after
 * the waterfall. Early hosts concatenate the returned array as-is.
 * @param systemPrompt - prompt registry from the current host.
 * @returns true when the host publishes `getSectionOrder`.
 */
export declare function hostSortsAssembledSections(systemPrompt: PromptOrderSource): boolean;
/**
 * Suppress the auto-generated Settings form when the host supports `configure`.
 * Early Settings services have no presentation policy and are left unchanged.
 * @param settings - optional settings service.
 * @param owner - plugin fiber that owns the policy.
 * @returns disposer, or a no-op when `configure` is absent.
 */
export declare function suppressGeneratedSettingsForm(settings: SettingsConfigureSource | undefined, owner: unknown): () => void;
//# sourceMappingURL=compat.d.ts.map