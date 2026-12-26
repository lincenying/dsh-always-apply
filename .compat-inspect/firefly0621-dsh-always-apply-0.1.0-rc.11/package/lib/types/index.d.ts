/**
 * Always-apply skill injection: standing instructions contributed to the system
 * prompt for skills marked `alwaysApply: true` (or listed in Config.names).
 *
 * Unlike a durable user message, the rendered rules live in a
 * `system-prompt/assemble` section: the catalog is re-evaluated on every
 * assembly (memoized per agent and invalidated by `skills/change`), so
 * membership and bodies refresh without accumulating conversation history and
 * compaction never shadows them. An incomplete skills snapshot reuses the last
 * complete render for that agent instead of clearing standing instructions.
 * Skill bodies must stay free of `{{...}}` prompt-variable syntax — the
 * section is interpolated by the prompt renderer, so such skills are skipped
 * with a warning.
 *
 * @module @firefly0621/dsh-always-apply
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type SkillDefinition } from '@deepseek-ai/dsh-skill';
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "always-apply";
/** Skills registry for discovery and loading. */
export declare const inject: string[];
/** Always-apply consumer configuration. Invalid values fail plugin load. */
export interface Config {
    /**
     * Skill names to inject even when frontmatter omits `alwaysApply`.
     * Empty by default. Forced names bypass `modelInvocable` the same way
     * frontmatter `alwaysApply` does: this path is host standing instructions,
     * not the model-facing `skill` catalog.
     */
    names?: string[];
    /** Skill names excluded from always-apply injection even when marked. */
    disabledNames?: string[];
    /**
     * When true (default), skip injection for sessions whose header origin is
     * `subagent`.
     */
    skipSubagent?: boolean;
    /**
     * Maximum UTF-8 byte length of the complete always-apply section text
     * (reminder envelope plus every rendered skill body). Skills that would push
     * the complete text over the budget are skipped with a warning.
     * Default 100000.
     */
    maxTotalBytes?: number;
}
/** Schemastery validation for {@link Config}. */
export declare const Config: z<Config>;
/**
 * Render the always-apply standing-instructions text for the given skills:
 * a short reminder naming the set, then each skill's canonical
 * `<skill_content>` block.
 * @param skills - loaded definitions to render, in injection order.
 * @returns the rendered instructions text.
 */
export declare function renderAlwaysApplyText(skills: readonly SkillDefinition[]): string;
/**
 * Always-apply consumer: contributes a `skill:always-apply` system-prompt
 * section assembled per step. Rendering is memoized per agent and invalidated
 * by `skills/change` (membership or body refresh) and by agent disposal
 * (eviction); a warm cache keeps each assembly a plain section unshift.
 * Incomplete snapshots do not overwrite the warm cache: the last complete
 * render is reused until discovery completes again.
 * @param ctx - Cordis context with `skills`.
 * @param config - optional name overrides, subagent skip, and byte budget.
 */
export declare function apply(ctx: Context, config?: Config): void;
//# sourceMappingURL=index.d.ts.map