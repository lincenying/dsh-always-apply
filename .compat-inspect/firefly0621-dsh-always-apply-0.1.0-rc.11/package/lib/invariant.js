//#region lib/types/invariant.js
/**
* Package-owned invariant companion for `@firefly0621/dsh-always-apply`.
* @module @firefly0621/dsh-always-apply/invariant
*/
const PACKAGE_NAME = "@firefly0621/dsh-always-apply";
/** Cordis companion plugin name. */
const name = "always-apply-invariant";
/** Service required before the companion can reserve package ownership. */
const inject = ["invariants"];
/**
* No runtime invariant: this package only listens on `system-prompt/assemble`
* and derives injection from the skills registry; it owns no durable relation
* to check beyond that consumer behavior.
*/
const install = () => {};
/**
* Register this package's invariant companion.
* @param ctx - Cordis context carrying the invariant service.
* @returns the installed registration's disposer after setup succeeds.
*/
const apply = (ctx) => Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install));
//#endregion
export { apply, inject, name };
