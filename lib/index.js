import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import z from "@deepseek-ai/schemastery";
import { access, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { parse, stringify } from "yaml";
import { watch } from "node:fs";
import picomatch from "picomatch";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
//#region lib/types/parse.js
/**
* Parse and serialize Cursor-aligned `.mdc` project rules.
* @module @firefly0621/dsh-always-apply
*/
/**
* Classify a rule from normalized frontmatter fields.
* Priority: always (`alwaysApply: true`) → specific (non-empty `globs`) → inactive.
* @param input - normalized frontmatter fields.
* @returns the apply type.
*/
function classifyApplyType(input) {
	if (input.alwaysApply === true) return "always";
	if ((input.globs?.length ?? 0) > 0) return "specific";
	return "inactive";
}
/**
* Normalize YAML `globs` (string, comma-separated string, or string array) to a clean list.
* @param value - raw frontmatter globs value.
* @returns trimmed non-empty glob patterns in order.
*/
function normalizeGlobs(value) {
	if (value === void 0 || value === null) return [];
	if (typeof value === "string") return value.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
	if (Array.isArray(value)) {
		const out = [];
		for (const entry of value) {
			if (typeof entry !== "string") throw new TypeError("frontmatter field \"globs\" entries must be strings");
			const trimmed = entry.trim();
			if (trimmed.length > 0) out.push(trimmed);
		}
		return out;
	}
	throw new TypeError("frontmatter field \"globs\" must be a string or string array");
}
/**
* Whether the text contains a complete `{{...}}` group the prompt renderer cannot carry.
* @param text - candidate body text.
* @returns true when any `{{` is closed by a later `}}`.
*/
function hasPromptVariableSyntax(text) {
	for (let open = text.indexOf("{{"); open >= 0; open = text.indexOf("{{", open + 2)) if (text.indexOf("}}", open + 2) >= 0) return true;
	return false;
}
/**
* Parse a leading `---` YAML frontmatter block and markdown body from an `.mdc` file.
* @param raw - complete file text.
* @returns classified document fields.
*/
function parseMdcDocument(raw) {
	const normalized = raw.replace(/^\uFEFF/, "");
	if (!normalized.startsWith("---")) throw new Error("mdc rule requires YAML frontmatter delimited by ---");
	const afterOpen = normalized.slice(3);
	const newline = afterOpen.match(/^\r?\n/);
	if (newline === null) throw new Error("mdc rule frontmatter opening --- must end a line");
	const rest = afterOpen.slice(newline[0].length);
	const closeMatch = rest.match(/\r?\n---[ \t]*(?:\r?\n|$)/);
	if (closeMatch === null || closeMatch.index === void 0) throw new Error("mdc rule frontmatter is missing the closing ---");
	const yamlText = rest.slice(0, closeMatch.index);
	const body = rest.slice(closeMatch.index + closeMatch[0].length);
	let data;
	try {
		data = parse(yamlText);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`mdc rule frontmatter is invalid YAML: ${message}`);
	}
	if (data === null || data === void 0) data = {};
	if (typeof data !== "object" || Array.isArray(data)) throw new Error("mdc rule frontmatter must be a YAML mapping");
	const record = data;
	const alwaysApply = frontmatterBoolean(record, "alwaysApply") ?? false;
	if (record.description !== void 0 && typeof record.description !== "string") throw new TypeError("frontmatter field \"description\" must be a string");
	const description = typeof record.description === "string" ? record.description : "";
	const globs = normalizeGlobs(record.globs);
	if (hasPromptVariableSyntax(body)) throw new Error("mdc rule body contains {{...}} prompt-variable syntax the system prompt cannot carry");
	const applyType = classifyApplyType({
		alwaysApply,
		description,
		globs
	});
	return {
		applyType,
		description: description.trim(),
		globs,
		alwaysApply: applyType === "always",
		body
	};
}
/**
* Serialize an editor document to `.mdc` text using the Settings write-back shapes.
* @param doc - apply type, fields, and body.
* @returns file text with YAML frontmatter and body.
*/
function serializeMdcDocument(doc) {
	const mapping = {};
	switch (doc.applyType) {
		case "always":
			mapping.alwaysApply = true;
			if (doc.description.trim().length > 0) mapping.description = doc.description.trim();
			break;
		case "specific":
			mapping.alwaysApply = false;
			if (doc.description.trim().length > 0) mapping.description = doc.description.trim();
			mapping.globs = [...doc.globs];
			break;
		default: return doc.applyType;
	}
	const yaml = stringify(mapping, { lineWidth: 0 }).trimEnd();
	const body = doc.body.endsWith("\n") || doc.body.length === 0 ? doc.body : `${doc.body}\n`;
	return `---\n${yaml}\n---\n${body.startsWith("\n") ? body : `\n${body}`}`;
}
/**
* Parse a frontmatter boolean using common YAML / English spellings.
* @param data - parsed frontmatter object.
* @param key - field name.
* @returns boolean when present; undefined when absent.
*/
function frontmatterBoolean(data, key) {
	if (!(key in data)) return void 0;
	const value = data[key];
	if (typeof value === "boolean") return value;
	if (typeof value === "string") switch (value.trim().toLowerCase()) {
		case "true":
		case "yes":
		case "on": return true;
		case "false":
		case "no":
		case "off": return false;
	}
	throw new TypeError(`frontmatter field "${key}" must be a boolean`);
}
//#endregion
//#region lib/types/load.js
/**
* Load and cache project rules from a `.dsh/rules` tree.
* @module @firefly0621/dsh-always-apply
*/
/**
* Recursively load every valid `*.mdc` under `rulesRoot`, sorted by id.
* Missing roots yield an empty list. Invalid files are skipped with {@link LoadRulesOptions.onWarning}.
* @param rulesRoot - absolute path to the rules directory.
* @param options - optional signal and warning sink.
* @returns parsed rules bound to workspace-relative ids.
*/
async function loadRules(rulesRoot, options = {}) {
	options.signal?.throwIfAborted();
	let rootStat;
	try {
		rootStat = await stat(rulesRoot);
	} catch {
		return [];
	}
	if (!rootStat.isDirectory()) {
		options.onWarning?.(`rules root is not a directory: ${rulesRoot}`);
		return [];
	}
	const files = [];
	await walkMdcFiles(rulesRoot, rulesRoot, files, options.signal);
	files.sort((left, right) => compareCodePoints(toPosix(relative(rulesRoot, left)), toPosix(relative(rulesRoot, right))));
	const rules = [];
	for (const absolutePath of files) {
		options.signal?.throwIfAborted();
		const relativePath = toPosix(relative(rulesRoot, absolutePath));
		const id = relativePath.replace(/\.mdc$/i, "");
		let raw;
		try {
			raw = await readFile(absolutePath, "utf8");
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			options.onWarning?.(`rules: skipping ${relativePath} — unreadable (${message})`);
			continue;
		}
		try {
			const parsed = parseMdcDocument(raw);
			rules.push({
				...parsed,
				id,
				relativePath,
				absolutePath
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			options.onWarning?.(`rules: skipping ${relativePath} — ${message}`);
		}
	}
	return rules;
}
/**
* Cache of loaded rule lists keyed by absolute rules-root path.
* Call {@link RuleCache.invalidate} after Settings write/delete or external edits
* when filesystem watch is enabled.
*/
var RuleCache = class {
	#entries = /* @__PURE__ */ new Map();
	/** Number of cached roots (including in-flight loads). */
	get size() {
		return this.#entries.size;
	}
	/**
	* Return the cached rule list for `rulesRoot`, loading on miss.
	* @param rulesRoot - absolute rules directory.
	* @param options - forwarded to {@link loadRules} on miss.
	* @returns parsed rules for that root.
	*/
	get(rulesRoot, options = {}) {
		const key = rulesRoot;
		const existing = this.#entries.get(key);
		if (existing !== void 0) return existing;
		const loading = loadRules(rulesRoot, options).catch((error) => {
			this.#entries.delete(key);
			throw error;
		});
		this.#entries.set(key, loading);
		return loading;
	}
	/**
	* Drop one root's cache entry, or every entry when `rulesRoot` is omitted.
	* @param rulesRoot - absolute rules directory to drop; omit to clear all.
	*/
	invalidate(rulesRoot) {
		if (rulesRoot === void 0) {
			this.#entries.clear();
			return;
		}
		this.#entries.delete(rulesRoot);
	}
};
async function walkMdcFiles(rulesRoot, directory, out, signal) {
	signal?.throwIfAborted();
	const entries = await readdir(directory, { withFileTypes: true });
	for (const entry of entries) {
		signal?.throwIfAborted();
		const absolutePath = join(directory, entry.name);
		if (entry.isDirectory()) {
			await walkMdcFiles(rulesRoot, absolutePath, out, signal);
			continue;
		}
		if (!entry.isFile()) continue;
		if (!entry.name.toLowerCase().endsWith(".mdc")) continue;
		out.push(absolutePath);
	}
}
function toPosix(path) {
	return path.split(sep).join("/");
}
function compareCodePoints(left, right) {
	if (left < right) return -1;
	if (left > right) return 1;
	return 0;
}
//#endregion
//#region lib/types/watch.js
/**
* Debounced filesystem watch for project-rules cache invalidation.
* @module @firefly0621/dsh-always-apply
*/
/**
* Watch one or more rules roots and debounce cache invalidation on external edits.
*/
var RulesRootWatcher = class {
	#debounceMs;
	#onInvalidate;
	#onWarning;
	#watchers = /* @__PURE__ */ new Map();
	#timers = /* @__PURE__ */ new Map();
	#disposed = false;
	/**
	* @param options - debounce window, invalidation callback, and optional warnings.
	*/
	constructor(options) {
		this.#debounceMs = options.debounceMs ?? 100;
		this.#onInvalidate = options.onInvalidate;
		this.#onWarning = options.onWarning;
	}
	/**
	* Start watching `rulesRoot` when it is not already watched.
	* @param rulesRoot - absolute rules directory.
	*/
	ensure(rulesRoot) {
		if (this.#disposed || this.#watchers.has(rulesRoot)) return;
		let watcher;
		try {
			watcher = watch(rulesRoot, { recursive: true }, () => {
				this.scheduleInvalidate(rulesRoot);
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.#onWarning?.(`rules: cannot watch ${rulesRoot} (${message})`);
			return;
		}
		watcher.on("error", (error) => {
			const message = error instanceof Error ? error.message : String(error);
			this.#onWarning?.(`rules: watcher error on ${rulesRoot} (${message})`);
		});
		this.#watchers.set(rulesRoot, watcher);
	}
	/**
	* Debounce invalidation for one rules root (exposed for tests).
	* @param rulesRoot - absolute rules directory.
	*/
	scheduleInvalidate(rulesRoot) {
		if (this.#disposed) return;
		const existing = this.#timers.get(rulesRoot);
		if (existing !== void 0) clearTimeout(existing);
		const timer = setTimeout(() => {
			this.#timers.delete(rulesRoot);
			if (this.#disposed) return;
			this.#onInvalidate(rulesRoot);
		}, this.#debounceMs);
		this.#timers.set(rulesRoot, timer);
	}
	/** Close every watcher and cancel pending debounced invalidations. */
	dispose() {
		this.#disposed = true;
		for (const timer of this.#timers.values()) clearTimeout(timer);
		this.#timers.clear();
		for (const watcher of this.#watchers.values()) watcher.close();
		this.#watchers.clear();
	}
};
//#endregion
//#region lib/types/paths.js
/**
* In-context path collection and Specific-Files glob matching for project rules.
* @module @firefly0621/dsh-always-apply
*/
const FILE_TOUCH_TOOL_NAMES = new Set([
	"read",
	"write",
	"edit"
]);
/** Matches workspace-ish path tokens in user prose (posix or Windows). */
const PATH_TOKEN = /(?:^|[\s`'"({\[<])((?:[A-Za-z]:)?(?:\.?\.?\/|\\)?[\w.@+-]+(?:[\\/][\w.@+-]+)+)/g;
/**
* Extract path-like tokens from user-visible text (including `@path` mention forms).
* @param text - user message text.
* @returns ordered unique path tokens as they appeared (trimmed, without leading `@`).
*/
function pathTokensFromText(text) {
	const found = [];
	const seen = /* @__PURE__ */ new Set();
	const normalized = text.replace(/(^|[\s])@((?:[\w.@+-]+[\\/])+[\w.@+-]+)/g, "$1$2");
	for (const match of normalized.matchAll(PATH_TOKEN)) {
		const token = match[1]?.replace(/[),.;:!?]+$/u, "") ?? "";
		if (token.length === 0 || seen.has(token)) continue;
		seen.add(token);
		found.push(token);
	}
	return found;
}
/**
* Read `file_path` from a read/write/edit tool-call arguments JSON string.
* @param name - tool name.
* @param argumentsJson - serialized tool arguments.
* @returns file path when present; otherwise undefined.
*/
function filePathFromToolCall(name, argumentsJson) {
	if (!FILE_TOUCH_TOOL_NAMES.has(name)) return void 0;
	let parsed;
	try {
		parsed = JSON.parse(argumentsJson);
	} catch {
		return;
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
	if (!("file_path" in parsed) || typeof parsed.file_path !== "string") return;
	const filePath = parsed.file_path.trim();
	return filePath.length > 0 ? filePath : void 0;
}
/**
* Build the v1 in-context path set for Specific Files matching.
* Union of tool-touched `file_path` values from session `tool/call` events and path tokens
* from durable user message text (full window scanned).
* @param agent - session-bearing agent.
* @returns deduped paths suitable for {@link ruleMatchesContext}.
*/
function collectInContextPaths(agent) {
	const toolCalls = [];
	const userTexts = [];
	for (const event of agent.session.snapshotEvents()) {
		if (event.type === "tool/call") {
			toolCalls.push({
				name: event.data.name,
				arguments: event.data.arguments
			});
			continue;
		}
		if (event.type === "user/message") {
			for (const block of event.data.content) if (block.type === "text") userTexts.push(block.text);
		}
	}
	return collectInContextPathsFromParts({
		toolCalls,
		userTexts
	});
}
/**
* Collect in-context paths from plain tool-call and user-text parts (unit-test face).
* @param parts - tool calls and user texts.
* @returns deduped paths in discovery order.
*/
function collectInContextPathsFromParts(parts) {
	const found = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (path) => {
		if (seen.has(path)) return;
		seen.add(path);
		found.push(path);
	};
	for (const call of parts.toolCalls ?? []) {
		const path = filePathFromToolCall(call.name, call.arguments);
		if (path !== void 0) add(path);
	}
	for (const text of parts.userTexts ?? []) for (const token of pathTokensFromText(text)) add(token);
	return found;
}
/**
* Whether any in-context path matches any of the rule globs relative to the workspace root.
* @param globs - rule glob patterns.
* @param paths - in-context paths (absolute or workspace-relative).
* @param workspaceRoot - absolute workspace root used to relativize absolute paths.
* @returns true when at least one path matches.
*/
function ruleMatchesContext(globs, paths, workspaceRoot) {
	if (globs.length === 0 || paths.length === 0) return false;
	const isMatch = picomatch([...globs], {
		dot: true,
		windows: true
	});
	for (const path of paths) {
		const relativePath = toWorkspaceRelative(path, workspaceRoot);
		if (relativePath === void 0) continue;
		if (isMatch(relativePath)) return true;
	}
	return false;
}
/**
* Normalize a path to a posix-relative workspace path for glob matching.
* @param path - absolute or relative path from context.
* @param workspaceRoot - absolute workspace root.
* @returns posix relative path, or undefined when the path escapes the workspace.
*/
function toWorkspaceRelative(path, workspaceRoot) {
	const rel = isAbsolute(path) ? relative(workspaceRoot, path) : path;
	if (rel.startsWith("..") || isAbsolute(rel)) return void 0;
	return rel.split(sep).join("/");
}
//#endregion
//#region lib/types/render.js
/**
* Render project-rule prompt markup and the `rules:project` section.
* @module @firefly0621/dsh-always-apply
*/
/**
* Escape text for inclusion inside XML-ish prompt markup attributes and bodies.
* @param value - raw text.
* @returns escaped text.
*/
function escapeText(value) {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");
}
/**
* Render one rule body as a `<rule_content>` block.
* @param rule - rule id and markdown body.
* @returns markup block.
*/
function renderRuleContent(rule) {
	return `<rule_content name="${escapeText(rule.id)}">\n${rule.body}\n</rule_content>`;
}
/**
* Build the full `rules:project` section text.
* @param parts - auto-attached rule bodies (Always and matching Specific).
* @returns section text, or empty string when there is nothing to contribute.
*/
function renderProjectRulesSection(parts) {
	if (parts.autoAttached.length === 0) return "";
	const chunks = [
		"<system-reminder>",
		"The following project rules are in effect for this session. Follow these rule bodies for the rest of the conversation.",
		"</system-reminder>"
	];
	const names = parts.autoAttached.map((rule) => `- ${escapeText(rule.id)}`).join("\n");
	chunks.push("", "<auto_attached_rules>", names, "</auto_attached_rules>", "");
	chunks.push(parts.autoAttached.map((rule) => renderRuleContent(rule)).join("\n\n"));
	return chunks.join("\n");
}
/**
* UTF-8 byte length of a string.
* @param value - text to measure.
* @returns byte length.
*/
function utf8ByteLength(value) {
	return new TextEncoder().encode(value).byteLength;
}
//#endregion
//#region lib/types/resolve-root.js
/**
* Resolve the on-disk rules directory under a workspace root.
* @module @firefly0621/dsh-always-apply
*/
/** Default relative rules directory. */
const DEFAULT_RULES_DIR = ".dsh/rules";
/**
* Resolve the absolute rules directory under a workspace root.
* @param workspaceRoot - absolute session cwd / workspace root.
* @param rulesDir - configured relative directory (default `.dsh/rules`).
* @returns absolute rules root.
*/
function resolveRulesRoot(workspaceRoot, rulesDir = DEFAULT_RULES_DIR) {
	if (rulesDir.length === 0) throw new Error("rules: rulesDir must be a non-empty relative path");
	if (isAbsolute(rulesDir)) throw new Error("rules: rulesDir must be a relative path under the workspace root");
	const normalized = rulesDir.split(/[\\/]/).filter((part) => part.length > 0 && part !== ".");
	if (normalized.some((part) => part === "..")) throw new Error("rules: rulesDir must not contain \"..\" segments");
	const root = resolve(workspaceRoot);
	const candidate = resolve(root, ...normalized);
	if (!(candidate === root || candidate.startsWith(root + sep))) throw new Error("rules: rulesDir escapes the workspace root");
	return candidate;
}
//#endregion
//#region lib/types/remote.js
/**
* Typert Remote gateway for project-rule CRUD and session apply.
* @module @firefly0621/dsh-always-apply
*/
var __runInitializers = function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) if (kind === "field") initializers.unshift(_);
		else descriptor[key] = _;
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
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
			_list_decorators = [Remote("list")];
			_read_decorators = [Remote("read")];
			_write_decorators = [Remote("write")];
			_delete_decorators = [Remote("delete")];
			__esDecorate(this, null, _list_decorators, {
				kind: "method",
				name: "list",
				static: false,
				private: false,
				access: {
					has: (obj) => "list" in obj,
					get: (obj) => obj.list
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _read_decorators, {
				kind: "method",
				name: "read",
				static: false,
				private: false,
				access: {
					has: (obj) => "read" in obj,
					get: (obj) => obj.read
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _write_decorators, {
				kind: "method",
				name: "write",
				static: false,
				private: false,
				access: {
					has: (obj) => "write" in obj,
					get: (obj) => obj.write
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _delete_decorators, {
				kind: "method",
				name: "delete",
				static: false,
				private: false,
				access: {
					has: (obj) => "delete" in obj,
					get: (obj) => obj.delete
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		cache = __runInitializers(this, _instanceExtraInitializers);
		rulesDir;
		defaultWorkspaceRoot;
		/**
		* @param ctx - Cordis context (registers service key `projectRules`).
		* @param options - shared rule cache and configured relative rules directory.
		*/
		constructor(ctx, options) {
			super(ctx, "projectRules");
			this.cache = options.cache;
			this.rulesDir = options.rulesDir;
			if (options.defaultWorkspaceRoot !== void 0) {
				if (!isAbsolute(options.defaultWorkspaceRoot)) throw new Error("projectRules: defaultWorkspaceRoot must be an absolute path");
				this.defaultWorkspaceRoot = resolve(options.defaultWorkspaceRoot);
			}
		}
		/**
		* Resolve workspace root with fallback to default.
		* @param workspaceRoot - explicit workspace root, or undefined to use default.
		* @returns resolved workspace root.
		*/
		resolveWorkspaceRoot(workspaceRoot) {
			if (workspaceRoot !== void 0 && workspaceRoot.length > 0) return workspaceRoot;
			if (this.defaultWorkspaceRoot !== void 0) return this.defaultWorkspaceRoot;
			throw new Error("workspaceRoot is required when no defaultWorkspaceRoot is configured");
		}
		/**
		* List every valid rule under the workspace rules root.
		* @param workspaceRoot - absolute workspace root (session cwd), or undefined to use default.
		* @returns list rows sorted by id.
		*/
		async list(workspaceRoot) {
			return (await this.load(this.resolveWorkspaceRoot(workspaceRoot))).map(toListItem);
		}
		/**
		* Read one rule by id.
		* @param workspaceRoot - absolute workspace root, or undefined to use default.
		* @param id - rule id.
		* @returns full detail.
		*/
		async read(workspaceRoot, id) {
			return toDetail(await this.requireRule(this.resolveWorkspaceRoot(workspaceRoot), id));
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
			if (input.applyType === "specific" && input.globs.length === 0) throw new Error("specific-file rules require at least one glob");
			const doc = {
				applyType: input.applyType,
				description: input.description,
				globs: input.globs,
				body: input.body
			};
			parseMdcDocument(serializeMdcDocument(doc));
			const rulesRoot = this.rulesRootFor(resolvedRoot);
			await mkdir(rulesRoot, { recursive: true });
			const targetPath = ruleFilePath(rulesRoot, id);
			const previousId = input.previousId !== void 0 ? assertRuleId(input.previousId) : void 0;
			if (previousId !== void 0 && previousId !== id) {
				if (await pathExists(targetPath)) throw new Error(`cannot rename to "${id}": a rule with that id already exists`);
				const previousPath = ruleFilePath(rulesRoot, previousId);
				await mkdir(dirname(targetPath), { recursive: true });
				await writeFile(targetPath, serializeMdcDocument(doc), "utf8");
				await rm(previousPath, { force: true });
			} else {
				await mkdir(dirname(targetPath), { recursive: true });
				await writeFile(targetPath, serializeMdcDocument(doc), "utf8");
			}
			if (previousId !== void 0 && previousId !== id) try {
				await rm(dirname(ruleFilePath(rulesRoot, previousId)), { recursive: false });
			} catch {}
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
			if (!await pathExists(absolutePath)) throw new Error(`rule "${id}" does not exist`);
			await rm(absolutePath, { force: true });
			this.cache.invalidate(rulesRoot);
			return { ok: true };
		}
		rulesRootFor(workspaceRoot) {
			return resolveRulesRoot(resolve(workspaceRoot), this.rulesDir);
		}
		async load(workspaceRoot) {
			const rulesRoot = this.rulesRootFor(workspaceRoot);
			return this.cache.get(rulesRoot, { onWarning: (message) => {
				this.ctx.logger.warn(message);
			} });
		}
		async requireRule(workspaceRoot, id) {
			const normalized = assertRuleId(id);
			const rule = (await this.load(workspaceRoot)).find((entry) => entry.id === normalized);
			if (rule === void 0) throw new Error(`rule "${normalized}" is unknown or no longer available`);
			return rule;
		}
	};
})();
/**
* Reject empty, absolute, or escaping rule ids.
* @param id - candidate id.
* @returns normalized posix id.
*/
function assertRuleId(id) {
	const trimmed = id.trim().replaceAll("\\", "/");
	if (trimmed.length === 0) throw new Error("rule id must be a non-empty string");
	if (trimmed.startsWith("/") || /^[A-Za-z]:/.test(trimmed)) throw new Error("rule id must be a relative path");
	const parts = trimmed.split("/").filter((part) => part.length > 0);
	if (parts.some((part) => part === "." || part === "..")) throw new Error("rule id must not contain \".\" or \"..\" segments");
	if (parts.some((part) => part.toLowerCase().endsWith(".mdc"))) throw new Error("rule id must not include the .mdc extension");
	return parts.join("/");
}
function ruleFilePath(rulesRoot, id) {
	const absolutePath = join(rulesRoot, ...id.split("/")) + ".mdc";
	const root = resolve(rulesRoot);
	const candidate = resolve(absolutePath);
	if (!(candidate === root || candidate.startsWith(root + sep))) throw new Error("rule path escapes the rules root");
	return candidate;
}
async function pathExists(absolutePath) {
	try {
		await access(absolutePath);
		return true;
	} catch {
		return false;
	}
}
function toListItem(rule) {
	return {
		id: rule.id,
		applyType: rule.applyType,
		description: rule.description,
		globs: [...rule.globs]
	};
}
function toDetail(rule) {
	return {
		...toListItem(rule),
		body: rule.body
	};
}
//#endregion
//#region lib/types/index.js
/**
* Project rules engine: load `.dsh/rules/*.mdc` and inject Always/Specific bodies
* into `system-prompt/assemble`.
*
* @module @firefly0621/dsh-always-apply
*/
/** Cordis plugin name used by loader diagnostics. */
const name = "rules";
/** Services required before this consumer can assemble prompt sections. */
const inject = ["systemPrompt"];
/** Prompt section name for project rules. */
const SECTION_NAME = "rules:project";
const DEFAULT_MAX_TOTAL_BYTES = 1e5;
const DEFAULT_WATCH_DEBOUNCE_MS = 100;
/** Schemastery validation for {@link ConfigShape}. */
const Config = z.object({
	rulesDir: z.string().default(DEFAULT_RULES_DIR),
	skipSubagent: z.boolean().default(true),
	maxTotalBytes: z.number().default(DEFAULT_MAX_TOTAL_BYTES),
	watchRules: z.boolean().default(true),
	watchDebounceMs: z.number().min(0).default(DEFAULT_WATCH_DEBOUNCE_MS),
	defaultWorkspaceRoot: z.string().default("")
});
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
function selectRulesForAssemble(rules, contextPaths, workspaceRoot, maxTotalBytes, onWarning) {
	const always = [];
	const specific = [];
	for (const rule of rules) switch (rule.applyType) {
		case "always":
			always.push(rule);
			break;
		case "specific":
			if (ruleMatchesContext(rule.globs, contextPaths, workspaceRoot)) specific.push(rule);
			break;
		case "inactive": break;
		default: return rule.applyType;
	}
	const autoAttached = [];
	const tryAdd = (rule) => {
		if (utf8ByteLength(renderProjectRulesSection({ autoAttached: [...autoAttached, rule] })) > maxTotalBytes) {
			onWarning(`rules: skipping "${rule.id}" — auto-attached section would exceed maxTotalBytes (${maxTotalBytes})`);
			return;
		}
		autoAttached.push(rule);
	};
	for (const rule of always) tryAdd(rule);
	for (const rule of specific) tryAdd(rule);
	return { autoAttached };
}
/**
* Project-rules consumer: contributes a `rules:project` system-prompt section.
* @param ctx - Cordis context with `system-prompt`.
* @param config - rules directory, subagent skip, and byte budget.
*/
function apply(ctx, config = {}) {
	ctx.inject(["settings"], (child) => {
		child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
	});
	const rulesDir = config.rulesDir ?? ".dsh/rules";
	const skipSubagent = config.skipSubagent ?? true;
	const maxTotalBytes = config.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
	assertPositiveInteger("maxTotalBytes", maxTotalBytes);
	const watchRules = config.watchRules ?? true;
	const watchDebounceMs = config.watchDebounceMs ?? DEFAULT_WATCH_DEBOUNCE_MS;
	const cache = new RuleCache();
	const watcher = watchRules ? new RulesRootWatcher({
		debounceMs: watchDebounceMs,
		onInvalidate: (rulesRoot) => {
			cache.invalidate(rulesRoot);
		},
		onWarning: (message) => {
			ctx.logger.warn(message);
		}
	}) : void 0;
	new ProjectRulesGateway(ctx, {
		cache,
		rulesDir,
		defaultWorkspaceRoot: config.defaultWorkspaceRoot?.trim() || void 0
	});
	ctx.on("system-prompt/assemble", async (_assembly, context, next) => {
		const agent = context.agent;
		if (agent === void 0 || skipSubagent && agent.session.header.origin === "subagent") return next();
		/* v8 ignore next -- agents normally carry an absolute cwd. */
		const workspaceRoot = resolve(agent.session.header.cwd ?? process.cwd());
		let rulesRoot;
		try {
			rulesRoot = resolveRulesRoot(workspaceRoot, rulesDir);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			ctx.logger.warn(message);
			return next();
		}
		watcher?.ensure(rulesRoot);
		const text = renderProjectRulesSection(selectRulesForAssemble(await cache.get(rulesRoot, {
			...context.signal !== void 0 ? { signal: context.signal } : {},
			onWarning: (message) => {
				ctx.logger.warn(message);
			}
		}), collectInContextPaths(agent), workspaceRoot, maxTotalBytes, (message) => {
			ctx.logger.warn(message);
		}));
		if (text === "") return next();
		const result = await next();
		if (result.sections.some((section) => section.name === "rules:project")) return result;
		const order = ctx.systemPrompt.getSectionOrder("HARNESS_IDENTITY") - 1;
		return {
			...result,
			sections: [{
				name: SECTION_NAME,
				order,
				text
			}, ...result.sections]
		};
	});
	ctx.effect(() => () => {
		watcher?.dispose();
		cache.invalidate();
	}, "rules: dispose rule cache");
}
function assertPositiveInteger(field, value, minimum = 1) {
	if (!Number.isInteger(value) || value < minimum) throw new Error(`rules: ${field} must be an integer greater than or equal to ${minimum}`);
}
//#endregion
export { Config, DEFAULT_RULES_DIR, ProjectRulesGateway, RuleCache, RulesRootWatcher, SECTION_NAME, apply, assertRuleId, classifyApplyType, collectInContextPaths, collectInContextPathsFromParts, escapeText, filePathFromToolCall, hasPromptVariableSyntax, inject, loadRules, name, normalizeGlobs, parseMdcDocument, pathTokensFromText, renderProjectRulesSection, renderRuleContent, resolveRulesRoot, ruleMatchesContext, selectRulesForAssemble, serializeMdcDocument, utf8ByteLength };
