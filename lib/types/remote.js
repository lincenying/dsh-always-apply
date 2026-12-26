/**
 * Typert Remote gateway for project-rule CRUD and session apply.
 * @module @firefly0621/dsh-always-apply
 */
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol';
import { parseMdcDocument, serializeMdcDocument } from "./parse.js";
import { resolveRulesRoot } from "./resolve-root.js";
/**
 * Host Remote `projectRules` — list/read/write/delete `.mdc` files and apply one to a live session.
 *
 * State uses TypeScript `private` (not `#` fields): Typert Gateway invokes remotes with
 * Cordis's Service tracker proxy as `this`, and JS private fields reject that receiver.
 */
let ProjectRulesGateway = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _list_decorators;
    let _read_decorators;
    let _write_decorators;
    let _delete_decorators;
    return class ProjectRulesGateway extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _list_decorators = [Remote('list')];
            _read_decorators = [Remote('read')];
            _write_decorators = [Remote('write')];
            _delete_decorators = [Remote('delete')];
            __esDecorate(this, null, _list_decorators, { kind: "method", name: "list", static: false, private: false, access: { has: obj => "list" in obj, get: obj => obj.list }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _read_decorators, { kind: "method", name: "read", static: false, private: false, access: { has: obj => "read" in obj, get: obj => obj.read }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _write_decorators, { kind: "method", name: "write", static: false, private: false, access: { has: obj => "write" in obj, get: obj => obj.write }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _delete_decorators, { kind: "method", name: "delete", static: false, private: false, access: { has: obj => "delete" in obj, get: obj => obj.delete }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        cache = __runInitializers(this, _instanceExtraInitializers);
        rulesDir;
        defaultWorkspaceRoot;
        /**
         * @param ctx - Cordis context (registers service key `projectRules`).
         * @param options - shared rule cache and configured relative rules directory.
         */
        constructor(ctx, options) {
            super(ctx, 'projectRules');
            this.cache = options.cache;
            this.rulesDir = options.rulesDir;
            if (options.defaultWorkspaceRoot !== undefined) {
                if (!isAbsolute(options.defaultWorkspaceRoot)) {
                    throw new Error('projectRules: defaultWorkspaceRoot must be an absolute path');
                }
                this.defaultWorkspaceRoot = resolve(options.defaultWorkspaceRoot);
            }
        }
        /**
         * Resolve workspace root with fallback to default.
         * @param workspaceRoot - explicit workspace root, or undefined to use default.
         * @returns resolved workspace root.
         */
        resolveWorkspaceRoot(workspaceRoot) {
            if (workspaceRoot !== undefined && workspaceRoot.length > 0) {
                return workspaceRoot;
            }
            if (this.defaultWorkspaceRoot !== undefined) {
                return this.defaultWorkspaceRoot;
            }
            throw new Error('workspaceRoot is required when no defaultWorkspaceRoot is configured');
        }
        /**
         * List every valid rule under the workspace rules root.
         * @param workspaceRoot - absolute workspace root (session cwd), or undefined to use default.
         * @returns list rows sorted by id.
         */
        async list(workspaceRoot) {
            const rules = await this.load(this.resolveWorkspaceRoot(workspaceRoot));
            return rules.map(toListItem);
        }
        /**
         * Read one rule by id.
         * @param workspaceRoot - absolute workspace root, or undefined to use default.
         * @param id - rule id.
         * @returns full detail.
         */
        async read(workspaceRoot, id) {
            const rule = await this.requireRule(this.resolveWorkspaceRoot(workspaceRoot), id);
            return toDetail(rule);
        }
        /**
         * Create or update a rule file; optionally rename when `previousId` differs.
         * @param workspaceRoot - absolute workspace root, or undefined to use default.
         * @param input - write payload.
         * @returns the stored detail.
         */
        async write(workspaceRoot, input) {
            const resolvedRoot = this.resolveWorkspaceRoot(workspaceRoot);
            const id = assertRuleId(input.id);
            if (input.applyType === 'specific' && input.globs.length === 0) {
                throw new Error('specific-file rules require at least one glob');
            }
            const doc = {
                applyType: input.applyType,
                description: input.description,
                globs: input.globs,
                body: input.body,
            };
            // Validate round-trip before touching the filesystem.
            parseMdcDocument(serializeMdcDocument(doc));
            const rulesRoot = this.rulesRootFor(resolvedRoot);
            await mkdir(rulesRoot, { recursive: true });
            const targetPath = ruleFilePath(rulesRoot, id);
            const previousId = input.previousId !== undefined ? assertRuleId(input.previousId) : undefined;
            if (previousId !== undefined && previousId !== id) {
                if (await pathExists(targetPath)) {
                    throw new Error(`cannot rename to "${id}": a rule with that id already exists`);
                }
                const previousPath = ruleFilePath(rulesRoot, previousId);
                await mkdir(dirname(targetPath), { recursive: true });
                await writeFile(targetPath, serializeMdcDocument(doc), 'utf8');
                await rm(previousPath, { force: true });
            }
            else {
                await mkdir(dirname(targetPath), { recursive: true });
                await writeFile(targetPath, serializeMdcDocument(doc), 'utf8');
            }
            // Drop unused empty parents after rename is best-effort; ignore failures.
            if (previousId !== undefined && previousId !== id) {
                try {
                    await rm(dirname(ruleFilePath(rulesRoot, previousId)), { recursive: false });
                }
                catch {
                    // Directory not empty or missing.
                }
            }
            this.cache.invalidate(rulesRoot);
            return this.read(workspaceRoot, id);
        }
        /**
         * Delete one rule file.
         * @param workspaceRoot - absolute workspace root, or undefined to use default.
         * @param id - rule id.
         * @returns `{ ok: true }` when removed.
         */
        async delete(workspaceRoot, id) {
            const rulesRoot = this.rulesRootFor(this.resolveWorkspaceRoot(workspaceRoot));
            const absolutePath = ruleFilePath(rulesRoot, assertRuleId(id));
            if (!await pathExists(absolutePath)) {
                throw new Error(`rule "${id}" does not exist`);
            }
            await rm(absolutePath, { force: true });
            this.cache.invalidate(rulesRoot);
            return { ok: true };
        }
        rulesRootFor(workspaceRoot) {
            return resolveRulesRoot(resolve(workspaceRoot), this.rulesDir);
        }
        async load(workspaceRoot) {
            const rulesRoot = this.rulesRootFor(workspaceRoot);
            return this.cache.get(rulesRoot, {
                onWarning: (message) => { this.ctx.logger.warn(message); },
            });
        }
        async requireRule(workspaceRoot, id) {
            const normalized = assertRuleId(id);
            const rule = (await this.load(workspaceRoot)).find(entry => entry.id === normalized);
            if (rule === undefined) {
                throw new Error(`rule "${normalized}" is unknown or no longer available`);
            }
            return rule;
        }
    };
})();
export { ProjectRulesGateway };
/**
 * Reject empty, absolute, or escaping rule ids.
 * @param id - candidate id.
 * @returns normalized posix id.
 */
export function assertRuleId(id) {
    const trimmed = id.trim().replaceAll('\\', '/');
    if (trimmed.length === 0)
        throw new Error('rule id must be a non-empty string');
    if (trimmed.startsWith('/') || /^[A-Za-z]:/.test(trimmed)) {
        throw new Error('rule id must be a relative path');
    }
    const parts = trimmed.split('/').filter(part => part.length > 0);
    if (parts.some(part => part === '.' || part === '..')) {
        throw new Error('rule id must not contain "." or ".." segments');
    }
    if (parts.some(part => part.toLowerCase().endsWith('.mdc'))) {
        throw new Error('rule id must not include the .mdc extension');
    }
    return parts.join('/');
}
function ruleFilePath(rulesRoot, id) {
    const absolutePath = join(rulesRoot, ...id.split('/')) + '.mdc';
    const root = resolve(rulesRoot);
    const candidate = resolve(absolutePath);
    if (!(candidate === root || candidate.startsWith(root + sep))) {
        throw new Error('rule path escapes the rules root');
    }
    return candidate;
}
async function pathExists(absolutePath) {
    try {
        await access(absolutePath);
        return true;
    }
    catch {
        // Missing path is the common case for create/rename into a free id.
        return false;
    }
}
function toListItem(rule) {
    return {
        id: rule.id,
        applyType: rule.applyType,
        description: rule.description,
        globs: [...rule.globs],
    };
}
function toDetail(rule) {
    return {
        ...toListItem(rule),
        body: rule.body,
    };
}
//# sourceMappingURL=remote.js.map