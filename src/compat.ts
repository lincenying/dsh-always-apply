/**
 * Runtime shims so the rules plugin can run on the earliest DSH hosts and on
 * current releases whose session, prompt, and settings APIs have diverged.
 * @module @lincenying/dsh-always-apply
 */

/** Session face covering both `events` (early DSH) and `snapshotEvents` (later DSH). */
export interface SessionEventSource {
  readonly events?: readonly unknown[]
  snapshotEvents?: () => readonly unknown[]
}

/** Prompt registry face covering hosts with and without `getSectionOrder`. */
export interface PromptOrderSource {
  getSectionOrder?: (name: never) => number
}

/** Settings face covering hosts with and without `configure`. */
export interface SettingsConfigureSource {
  configure?: (presentation: { auto?: boolean }, owner?: never) => unknown
}

/**
 * Read the current session event log across DSH versions.
 * Early hosts expose `session.events`; later hosts expose `snapshotEvents()`.
 * @param session - live session object.
 * @returns event list, or an empty list when neither face is present.
 */
export function readSessionEvents<T>(session: SessionEventSource): readonly T[] {
  if (typeof session.snapshotEvents === 'function') {
    return session.snapshotEvents() as readonly T[]
  }
  if (session.events !== undefined) return session.events as readonly T[]
  return []
}

/**
 * Place project rules immediately before the harness identity section.
 * Early hosts hard-code identity at `-100` and have no `getSectionOrder`.
 * @param systemPrompt - prompt registry from the current host.
 * @returns finite section order.
 */
export function resolveRulesSectionOrder(systemPrompt: PromptOrderSource): number {
  if (typeof systemPrompt.getSectionOrder === 'function') {
    try {
      const identity = systemPrompt.getSectionOrder('HARNESS_IDENTITY' as never)
      if (Number.isFinite(identity)) return identity - 1
    } catch {
      // Hosts without the central order table still accept an explicit order.
    }
  }
  return -101
}

/**
 * Whether assembled sections on this host carry `order` and are re-sorted after
 * the waterfall. Early hosts concatenate the returned array as-is.
 * @param systemPrompt - prompt registry from the current host.
 * @returns true when the host publishes `getSectionOrder`.
 */
export function hostSortsAssembledSections(systemPrompt: PromptOrderSource): boolean {
  return typeof systemPrompt.getSectionOrder === 'function'
}

/**
 * Suppress the auto-generated Settings form when the host supports `configure`.
 * Early Settings services have no presentation policy and are left unchanged.
 * @param settings - optional settings service.
 * @param owner - plugin fiber that owns the policy.
 * @returns disposer, or a no-op when `configure` is absent.
 */
export function suppressGeneratedSettingsForm(
  settings: SettingsConfigureSource | undefined,
  owner: unknown,
): () => void {
  if (settings === undefined || typeof settings.configure !== 'function') {
    return () => {}
  }
  const dispose = settings.configure({ auto: false }, owner as never)
  return typeof dispose === 'function' ? dispose as () => void : () => {}
}
