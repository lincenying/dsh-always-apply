import { readFile } from "node:fs/promises";
import z from "@deepseek-ai/schemastery";
import { escapeText, renderSkillContent } from "@deepseek-ai/dsh-skill";
import { parse } from "yaml";
//#region lib/types/index.js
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
/** Cordis plugin name used by loader diagnostics. */
const name = "always-apply";
/** Skills registry for discovery and loading. */
const inject = ["skills"];
const DEFAULT_MAX_TOTAL_BYTES = 1e5;
/** Prompt section name for the always-apply standing instructions. */
const SECTION_NAME = "skill:always-apply";
/** Schemastery validation for {@link Config}. */
const Config = z.object({
	names: z.array(String).default([]),
	disabledNames: z.array(String).default([]),
	skipSubagent: z.boolean().default(true),
	maxTotalBytes: z.number().default(DEFAULT_MAX_TOTAL_BYTES)
});
/**
* Render the always-apply standing-instructions text for the given skills:
* a short reminder naming the set, then each skill's canonical
* `<skill_content>` block.
* @param skills - loaded definitions to render, in injection order.
* @returns the rendered instructions text.
*/
function renderAlwaysApplyText(skills) {
	return [
		"<system-reminder>",
		"The following always-apply skills are in effect for this session. Follow their instructions for the rest of the conversation.",
		"Do not call the `skill` tool again for these names unless their bodies are absent from the system prompt.",
		"",
		"<always_apply_skills>",
		skills.map((skill) => skill.name).map((name) => `- ${escapeText(name)}`).join("\n"),
		"</always_apply_skills>",
		"</system-reminder>",
		"",
		skills.map((skill) => renderSkillContent(skill)).join("\n\n")
	].join("\n");
}
/**
* Whether the text contains a complete `{{...}}` group — the prompt renderer
* would either substitute it as a variable or fail loud, so a section cannot
* carry it. Mirrors the renderer's own scan, not a regex over the body.
* @param text - candidate section text to inspect.
* @returns true when any `{{` is closed by a later `}}`.
*/
function hasPromptVariableSyntax(text) {
	for (let open = text.indexOf("{{"); open >= 0; open = text.indexOf("{{", open + 2)) if (text.indexOf("}}", open + 2) >= 0) return true;
	return false;
}
/**
* Read the typed `alwaysApply` field when the host's `dsh-skill` exposes one.
*
* Official `dsh-skill` releases before the fork's `alwaysApply` change do not
* put this field on {@link SkillSummary}; the predicate therefore returns
* `undefined` for those hosts so callers can fall back to loading and
* inspecting the full definition. A present but non-`true` value is a real
* `false`, and callers should skip the skill without loading it.
* @param summary - catalog summary to inspect.
* @returns `true` or `false` when the field is present, otherwise `undefined`.
*/
function summaryAlwaysApplyFlag(summary) {
	if (!("alwaysApply" in summary)) return void 0;
	return summary.alwaysApply === true;
}
/**
* Return whether one loaded skill opts into always-apply injection on any
* supported host. The typed `alwaysApply` field is preferred when present;
* otherwise a filesystem-backed skill's frontmatter is read from `path`.
* @param definition - loaded skill definition.
* @returns true only when the skill opts in.
*/
async function definitionIsAlwaysApply(definition) {
	const flag = definitionAlwaysApplyFlag(definition);
	if (flag !== void 0) return flag;
	if (definition.path === void 0) return false;
	return readAlwaysApplyFrontmatter(definition.path);
}
/**
* Read an always-apply boolean from a definition's direct or nested metadata.
* @param definition - loaded skill definition.
* @returns true, false, or undefined when no flag is present.
*/
function definitionAlwaysApplyFlag(definition) {
	if (definition.alwaysApply !== void 0) return definition.alwaysApply === true;
	const metadata = definition.metadata;
	if (metadata !== void 0 && typeof metadata === "object") {
		const flag = metadata.alwaysApply;
		if (flag !== void 0) return flag === true;
	}
}
/**
* Read `alwaysApply` from a skill file's YAML frontmatter.
* @param path - absolute skill file path.
* @returns true when the frontmatter field is truthy; false otherwise.
*/
async function readAlwaysApplyFrontmatter(path) {
	let raw;
	try {
		raw = await readFile(path, "utf8");
	} catch {
		return false;
	}
	const frontmatter = parseFrontmatter(raw);
	if (frontmatter === void 0) return false;
	try {
		return frontmatterBoolean(frontmatter, "alwaysApply") === true;
	} catch {
		return false;
	}
}
/**
* Parse a leading `---` YAML frontmatter block.
* @param raw - full skill source text.
* @returns parsed object data, or undefined when absent or invalid.
*/
function parseFrontmatter(raw) {
	const body = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw)?.[1];
	if (body === void 0) return void 0;
	let data;
	try {
		data = parse(body);
	} catch {
		return;
	}
	if (typeof data !== "object" || data === null || Array.isArray(data)) return void 0;
	return data;
}
/**
* Parse a frontmatter boolean using the same spellings as the filesystem
* skill provider.
* @param data - parsed frontmatter object.
* @param key - field name.
* @returns the boolean value, or undefined when the field is absent.
*/
function frontmatterBoolean(data, key) {
	if (!Object.hasOwn(data, key)) return void 0;
	const value = data[key];
	if (typeof value === "boolean") return value;
	if (value === 1 || value === "1") return true;
	if (value === 0 || value === "0") return false;
	if (typeof value === "string") switch (value.toLowerCase()) {
		case "true":
		case "yes":
		case "on": return true;
		case "false":
		case "no":
		case "off": return false;
	}
	throw new TypeError(`frontmatter field "${key}" must be a boolean`);
}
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
function apply(ctx, config = {}) {
	const forcedNames = new Set(config.names ?? []);
	const disabledNames = new Set(config.disabledNames ?? []);
	const skipSubagent = config.skipSubagent ?? true;
	const maxTotalBytes = config.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
	assertPositiveInteger("maxTotalBytes", maxTotalBytes);
	const cached = /* @__PURE__ */ new Map();
	const lastGood = /* @__PURE__ */ new Map();
	const compose = async (agent, signal) => {
		const lookup = {
			cwd: agent.session.header.cwd,
			signal,
			scope: agent
		};
		const snapshot = await ctx.skills.snapshot(lookup);
		if (!snapshot.complete) return { status: "incomplete" };
		const summaries = [...snapshot.skills].sort((left, right) => compareCodePoints(left.name, right.name)).filter((summary) => {
			if (disabledNames.has(summary.name)) return false;
			const forced = forcedNames.has(summary.name);
			const summaryFlag = summaryAlwaysApplyFlag(summary);
			return forced || summaryFlag !== false;
		});
		const resolved = await Promise.all(summaries.map(async (summary) => {
			const forced = forcedNames.has(summary.name);
			const summaryFlag = summaryAlwaysApplyFlag(summary);
			const skill = await ctx.skills.get(summary.name, lookup);
			if (skill === void 0) return void 0;
			if (!forced && summaryFlag === void 0 && !await definitionIsAlwaysApply(skill)) return void 0;
			if (hasPromptVariableSyntax(skill.content)) {
				ctx.logger.warn(`always-apply: skipping "${skill.name}" — body contains {{...}} prompt-variable syntax the system prompt cannot carry`);
				return;
			}
			return skill;
		}));
		const loaded = [];
		for (const skill of resolved) {
			if (skill === void 0) continue;
			if (utf8ByteLength(renderAlwaysApplyText([...loaded, skill])) > maxTotalBytes) {
				ctx.logger.warn(`always-apply: skipping "${skill.name}" — complete section would exceed maxTotalBytes (${maxTotalBytes})`);
				continue;
			}
			loaded.push(skill);
		}
		return {
			status: "complete",
			text: loaded.length === 0 ? "" : renderAlwaysApplyText(loaded)
		};
	};
	ctx.on("skills/change", () => {
		cached.clear();
	});
	ctx.on("agent/disposed", ({ agent }) => {
		cached.delete(agent);
		lastGood.delete(agent);
	});
	ctx.on("system-prompt/assemble", async (_assembly, context, next) => {
		const agent = context.agent;
		if (agent === void 0 || skipSubagent && agent.session.header.origin === "subagent") return next();
		let text = cached.get(agent);
		if (text === void 0) {
			const composed = await compose(agent, context.signal);
			if (composed.status === "incomplete") text = lastGood.get(agent) ?? "";
			else {
				text = composed.text;
				cached.set(agent, text);
				lastGood.set(agent, text);
			}
		}
		if (text === "") return next();
		const result = await next();
		return {
			...result,
			sections: [{
				name: SECTION_NAME,
				text
			}, ...result.sections]
		};
	});
}
function utf8ByteLength(value) {
	return new TextEncoder().encode(value).byteLength;
}
function compareCodePoints(left, right) {
	if (left < right) return -1;
	if (left > right) return 1;
	return 0;
}
function assertPositiveInteger(name, value, minimum = 1) {
	if (!Number.isInteger(value) || value < minimum) throw new Error(`always-apply: ${name} must be an integer greater than or equal to ${minimum}`);
}
//#endregion
export { Config, apply, inject, name, renderAlwaysApplyText };
