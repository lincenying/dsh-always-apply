/**
 * In-context path collection and Specific-Files glob matching for project rules.
 * @module @firefly0621/dsh-always-apply
 */
import type { Agent } from '@deepseek-ai/dsh-agent';
/**
 * Extract path-like tokens from user-visible text (including `@path` mention forms).
 * @param text - user message text.
 * @returns ordered unique path tokens as they appeared (trimmed, without leading `@`).
 */
export declare function pathTokensFromText(text: string): string[];
/**
 * Read `file_path` from a read/write/edit tool-call arguments JSON string.
 * @param name - tool name.
 * @param argumentsJson - serialized tool arguments.
 * @returns file path when present; otherwise undefined.
 */
export declare function filePathFromToolCall(name: string, argumentsJson: string): string | undefined;
/**
 * Build the v1 in-context path set for Specific Files matching.
 * Union of tool-touched `file_path` values from session `tool/call` events and path tokens
 * from durable user message text (full window scanned).
 * @param agent - session-bearing agent.
 * @returns deduped paths suitable for {@link ruleMatchesContext}.
 */
export declare function collectInContextPaths(agent: Agent): string[];
/**
 * Collect in-context paths from plain tool-call and user-text parts (unit-test face).
 * @param parts - tool calls and user texts.
 * @returns deduped paths in discovery order.
 */
export declare function collectInContextPathsFromParts(parts: {
    readonly toolCalls?: readonly {
        readonly name: string;
        readonly arguments: string;
    }[];
    readonly userTexts?: readonly string[];
}): string[];
/**
 * Whether any in-context path matches any of the rule globs relative to the workspace root.
 * @param globs - rule glob patterns.
 * @param paths - in-context paths (absolute or workspace-relative).
 * @param workspaceRoot - absolute workspace root used to relativize absolute paths.
 * @returns true when at least one path matches.
 */
export declare function ruleMatchesContext(globs: readonly string[], paths: readonly string[], workspaceRoot: string): boolean;
/**
 * Normalize a path to a posix-relative workspace path for glob matching.
 * @param path - absolute or relative path from context.
 * @param workspaceRoot - absolute workspace root.
 * @returns posix relative path, or undefined when the path escapes the workspace.
 */
export declare function toWorkspaceRelative(path: string, workspaceRoot: string): string | undefined;
//# sourceMappingURL=paths.d.ts.map