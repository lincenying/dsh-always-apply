/**
 * Client Typert face for `projectRules`. Uses `createTypertRemoteInfo` when the
 * host protocol publishes it; otherwise exports a static method table.
 */
import { z } from 'zod'

const PACKAGE = '@lincenying/dsh-always-apply'

const optionalWorkspaceRoot = () => z.union([z.undefined(), z.string()])
const ruleId = () => z.string()
const deleteResult = () => z.object({ ok: z.literal(true) })
const ruleListItem = () => z.object({
  id: z.string().readonly(),
  applyType: z.union([z.literal('always'), z.literal('specific'), z.literal('inactive')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
})
const ruleDetail = () => z.object({
  body: z.string().readonly(),
  id: z.string().readonly(),
  applyType: z.union([z.literal('always'), z.literal('specific'), z.literal('inactive')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
})
const ruleWriteInput = () => z.object({
  id: z.string().readonly(),
  previousId: z.string().readonly().optional(),
  applyType: z.union([z.literal('always'), z.literal('specific')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
  body: z.string().readonly(),
})

function codec(factory, typeSymbol) {
  return { mode: 'strict', typeSymbol, create: factory }
}

const methods = {
  'projectRules/delete': {
    service: 'projectRules',
    invocation: { kind: 'direct' },
    parameters: [
      { name: 'workspaceRoot', source: 'json', acceptsUndefined: true, codec: codec(optionalWorkspaceRoot, `${PACKAGE}#projectRules/delete:workspaceRoot`) },
      { name: 'id', source: 'json', codec: codec(ruleId, `${PACKAGE}#projectRules/delete:id`) },
    ],
    result: codec(deleteResult, `${PACKAGE}#projectRules/delete:result`),
  },
  'projectRules/list': {
    service: 'projectRules',
    invocation: { kind: 'direct' },
    parameters: [
      { name: 'workspaceRoot', source: 'json', acceptsUndefined: true, codec: codec(optionalWorkspaceRoot, `${PACKAGE}#projectRules/list:workspaceRoot`) },
    ],
    result: codec(() => z.array(ruleListItem()), `${PACKAGE}#projectRules/list:result`),
  },
  'projectRules/read': {
    service: 'projectRules',
    invocation: { kind: 'direct' },
    parameters: [
      { name: 'workspaceRoot', source: 'json', acceptsUndefined: true, codec: codec(optionalWorkspaceRoot, `${PACKAGE}#projectRules/read:workspaceRoot`) },
      { name: 'id', source: 'json', codec: codec(ruleId, `${PACKAGE}#projectRules/read:id`) },
    ],
    result: codec(ruleDetail, `${PACKAGE}/types#RuleDetail`),
  },
  'projectRules/write': {
    service: 'projectRules',
    invocation: { kind: 'direct' },
    parameters: [
      { name: 'workspaceRoot', source: 'json', acceptsUndefined: true, codec: codec(optionalWorkspaceRoot, `${PACKAGE}#projectRules/write:workspaceRoot`) },
      { name: 'input', source: 'json', codec: codec(ruleWriteInput, `${PACKAGE}/types#RuleWriteInput`) },
    ],
    result: codec(ruleDetail, `${PACKAGE}/types#RuleDetail`),
  },
}

async function loadCreateTypertRemoteInfo() {
  try {
    const mod = await import('@deepseek-ai/dsh-typert-protocol/remote-info')
    if (typeof mod.createTypertRemoteInfo === 'function') return mod.createTypertRemoteInfo
  } catch {
    // Early protocol releases do not publish the remote-info entry.
  }
  try {
    const mod = await import('@deepseek-ai/dsh-typert-protocol')
    if (typeof mod.createTypertRemoteInfo === 'function') return mod.createTypertRemoteInfo
  } catch {
    // Client faces still export a static method table when protocol is absent.
  }
  return undefined
}

const createTypertRemoteInfo = await loadCreateTypertRemoteInfo()
const TYPERT_REMOTE = createTypertRemoteInfo === undefined
  ? { package: PACKAGE, methods }
  : createTypertRemoteInfo({ package: PACKAGE, methods }, z)

export default TYPERT_REMOTE
