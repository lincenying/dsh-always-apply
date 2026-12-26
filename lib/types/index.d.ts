/**
 * Project rules engine: load `.dsh/rules/*.mdc` and inject Always/Specific bodies
 * into `system-prompt/assemble`.
 *
 * @module @firefly0621/dsh-always-apply
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { Config as ConfigShape, ParsedRule } from './types.ts';
export type { ParsedRule, RuleApplyType, RuleSettingsApplyType, RuleWriteDocument, RuleDetail, RuleListItem, RuleWriteInput } from './types.ts';
/** Plugin configuration (value export is the Schemastery validator below). */
export type Config = ConfigShape;
export { classifyApplyType, normalizeGlobs, parseMdcDocument, serializeMdcDocument, hasPromptVariableSyntax, } from './parse.ts';
export { loadRules, RuleCache } from './load.ts';
export { RulesRootWatcher, type RulesRootWatchOptions } from './watch.ts';
export { collectInContextPaths, collectInContextPathsFromParts, filePathFromToolCall, pathTokensFromText, ruleMatchesContext, } from './paths.ts';
export { escapeText, renderProjectRulesSection, renderRuleContent, utf8ByteLength, } from './render.ts';
export { DEFAULT_RULES_DIR, resolveRulesRoot } from './resolve-root.ts';
export { ProjectRulesGateway, assertRuleId, type ProjectRulesGatewayOptions, } from './remote.ts';
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "rules";
/** Services required before this consumer can assemble prompt sections. */
export declare const inject: string[];
/** Prompt section name for project rules. */
export declare const SECTION_NAME = "rules:project";
/** Schemastery validation for {@link ConfigShape}. */
export declare const Config: z<ConfigShape>;
/**
 * Select Always + matching Specific bodies under the auto-attach byte budget,
 * preferring Always when the budget is tight.
 * @param rules - all loaded rules.
 * @param contextPaths - in-context paths for Specific matching.
 * @param workspaceRoot - absolute workspace root.
 * @param maxTotalBytes - UTF-8 budget for the complete rendered auto-attached section.
 * @param onWarning - warning sink.
 * @returns auto-attached rules.
 */
export declare function selectRulesForAssemble(rules: readonly ParsedRule[], contextPaths: readonly string[], workspaceRoot: string, maxTotalBytes: number, onWarning: (message: string) => void): {
    readonly autoAttached: ParsedRule[];
};
/**
 * Project-rules consumer: contributes a `rules:project` system-prompt section.
 * @param ctx - Cordis context with `system-prompt`.
 * @param config - rules directory, subagent skip, and byte budget.
 */
export declare function apply(ctx: Context, config?: ConfigShape): void;
//# sourceMappingURL=index.d.ts.map