/**
 * Render project-rule prompt markup and the `rules:project` section.
 * @module @firefly0621/dsh-always-apply
 */
/**
 * Escape text for inclusion inside XML-ish prompt markup attributes and bodies.
 * @param value - raw text.
 * @returns escaped text.
 */
export declare function escapeText(value: string): string;
/**
 * Render one rule body as a `<rule_content>` block.
 * @param rule - rule id and markdown body.
 * @returns markup block.
 */
export declare function renderRuleContent(rule: {
    readonly id: string;
    readonly body: string;
}): string;
/**
 * Build the full `rules:project` section text.
 * @param parts - auto-attached rule bodies (Always and matching Specific).
 * @returns section text, or empty string when there is nothing to contribute.
 */
export declare function renderProjectRulesSection(parts: {
    readonly autoAttached: readonly {
        readonly id: string;
        readonly body: string;
    }[];
}): string;
/**
 * UTF-8 byte length of a string.
 * @param value - text to measure.
 * @returns byte length.
 */
export declare function utf8ByteLength(value: string): number;
//# sourceMappingURL=render.d.ts.map