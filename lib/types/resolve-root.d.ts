/**
 * Resolve the on-disk rules directory under a workspace root.
 * @module @firefly0621/dsh-always-apply
 */
/** Default relative rules directory. */
export declare const DEFAULT_RULES_DIR = ".dsh/rules";
/**
 * Resolve the absolute rules directory under a workspace root.
 * @param workspaceRoot - absolute session cwd / workspace root.
 * @param rulesDir - configured relative directory (default `.dsh/rules`).
 * @returns absolute rules root.
 */
export declare function resolveRulesRoot(workspaceRoot: string, rulesDir?: string): string;
//# sourceMappingURL=resolve-root.d.ts.map