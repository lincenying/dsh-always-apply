/**
 * Parse and serialize Cursor-aligned `.mdc` project rules.
 * @module @firefly0621/dsh-always-apply
 */
import type { ParsedMdcDocument, RuleApplyType, RuleFrontmatterInput, RuleWriteDocument } from './types.ts';
/**
 * Classify a rule from normalized frontmatter fields.
 * Priority: always (`alwaysApply: true`) → specific (non-empty `globs`) → inactive.
 * @param input - normalized frontmatter fields.
 * @returns the apply type.
 */
export declare function classifyApplyType(input: RuleFrontmatterInput): RuleApplyType;
/**
 * Normalize YAML `globs` (string, comma-separated string, or string array) to a clean list.
 * @param value - raw frontmatter globs value.
 * @returns trimmed non-empty glob patterns in order.
 */
export declare function normalizeGlobs(value: unknown): string[];
/**
 * Whether the text contains a complete `{{...}}` group the prompt renderer cannot carry.
 * @param text - candidate body text.
 * @returns true when any `{{` is closed by a later `}}`.
 */
export declare function hasPromptVariableSyntax(text: string): boolean;
/**
 * Parse a leading `---` YAML frontmatter block and markdown body from an `.mdc` file.
 * @param raw - complete file text.
 * @returns classified document fields.
 */
export declare function parseMdcDocument(raw: string): ParsedMdcDocument;
/**
 * Serialize an editor document to `.mdc` text using the Settings write-back shapes.
 * @param doc - apply type, fields, and body.
 * @returns file text with YAML frontmatter and body.
 */
export declare function serializeMdcDocument(doc: RuleWriteDocument): string;
//# sourceMappingURL=parse.d.ts.map