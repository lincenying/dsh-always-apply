/**
 * Typert Remote gateway for project-rule CRUD and session apply.
 * @module @firefly0621/dsh-always-apply
 */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { RuleCache } from './load.ts';
import type { RuleDetail, RuleListItem, RuleWriteInput } from './types.ts';
export type { RuleDetail, RuleListItem, RuleWriteInput } from './types.ts';
/** Options supplied when the gateway is constructed from the rules plugin. */
export interface ProjectRulesGatewayOptions {
    readonly cache: RuleCache;
    readonly rulesDir: string;
    readonly defaultWorkspaceRoot?: string | undefined;
}
/**
 * Host Remote `projectRules` — list/read/write/delete `.mdc` files and apply one to a live session.
 *
 * State uses TypeScript `private` (not `#` fields): Typert Gateway invokes remotes with
 * Cordis's Service tracker proxy as `this`, and JS private fields reject that receiver.
 */
export declare class ProjectRulesGateway extends TypertRemoteService {
    private readonly cache;
    private readonly rulesDir;
    private readonly defaultWorkspaceRoot;
    /**
     * @param ctx - Cordis context (registers service key `projectRules`).
     * @param options - shared rule cache and configured relative rules directory.
     */
    constructor(ctx: Context, options: ProjectRulesGatewayOptions);
    /**
     * Resolve workspace root with fallback to default.
     * @param workspaceRoot - explicit workspace root, or undefined to use default.
     * @returns resolved workspace root.
     */
    private resolveWorkspaceRoot;
    /**
     * List every valid rule under the workspace rules root.
     * @param workspaceRoot - absolute workspace root (session cwd), or undefined to use default.
     * @returns list rows sorted by id.
     */
    list(workspaceRoot?: string): Promise<RuleListItem[]>;
    /**
     * Read one rule by id.
     * @param workspaceRoot - absolute workspace root, or undefined to use default.
     * @param id - rule id.
     * @returns full detail.
     */
    read(workspaceRoot: string | undefined, id: string): Promise<RuleDetail>;
    /**
     * Create or update a rule file; optionally rename when `previousId` differs.
     * @param workspaceRoot - absolute workspace root, or undefined to use default.
     * @param input - write payload.
     * @returns the stored detail.
     */
    write(workspaceRoot: string | undefined, input: RuleWriteInput): Promise<RuleDetail>;
    /**
     * Delete one rule file.
     * @param workspaceRoot - absolute workspace root, or undefined to use default.
     * @param id - rule id.
     * @returns `{ ok: true }` when removed.
     */
    delete(workspaceRoot: string | undefined, id: string): Promise<{
        ok: true;
    }>;
    private rulesRootFor;
    private load;
    private requireRule;
}
/**
 * Reject empty, absolute, or escaping rule ids.
 * @param id - candidate id.
 * @returns normalized posix id.
 */
export declare function assertRuleId(id: string): string;
//# sourceMappingURL=remote.d.ts.map