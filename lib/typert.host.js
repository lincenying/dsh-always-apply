/**
 * Host Typert face for `projectRules`. The manifest shape follows the running
 * DSH loader: zod instances before 0.2.0, `create()` factories on 0.2.0, and
 * `createTypertRemoteInfo` from 0.2.1 onward.
 */
import { createRequire } from 'node:module'
import { z } from 'zod'

const PACKAGE = '@lincenying/dsh-always-apply'
const require = createRequire(import.meta.url)

const optionalWorkspaceRoot = () => z.union([z.undefined(), z.string()])
const ruleId = () => z.string()
const deleteResult = () => z.object({ ok: z.literal(true) })
const ruleListItem = () => z.object({
  id: z.string().readonly(),
  applyType: z.union([z.literal('always'), z.literal('specific'), z.literal('inactive')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
})
const ruleList = () => z.array(ruleListItem())
const ruleDetail = () => z.object({
  body: z.string().readonly(),
  id: z.string().readonly(),
  applyType: z.union([z.literal('always'), z.literal('specific'), z.literal('inactive')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
})
const ruleWriteInput = () => z.object({
  id: z.string().readonly().describe('Target id (posix path under rules root without `.mdc`).'),
  previousId: z.string().readonly().optional().describe('When set and different from `id`, rename the file after writing.'),
  applyType: z.union([z.literal('always'), z.literal('specific')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
  body: z.string().readonly(),
})
const ruleWriteInputStrict = () => z.strictObject({
  id: z.string().readonly().describe('Target id (posix path under rules root without `.mdc`).'),
  previousId: z.string().readonly().optional().describe('When set and different from `id`, rename the file after writing.'),
  applyType: z.union([z.literal('always'), z.literal('specific')]).readonly(),
  description: z.string().readonly(),
  globs: z.array(z.string()).readonly(),
  body: z.string().readonly(),
})

const ruleDetailJson = {
  type: 'object',
  properties: {
    body: { type: 'string' },
    id: { type: 'string' },
    applyType: { type: 'string', enum: ['always', 'specific', 'inactive'] },
    description: { type: 'string' },
    globs: { type: 'array', items: { type: 'string' } },
  },
  required: ['body', 'id', 'applyType', 'description', 'globs'],
  additionalProperties: true,
}
const ruleWriteJson = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Target id (posix path under rules root without `.mdc`).' },
    previousId: { type: 'string', description: 'When set and different from `id`, rename the file after writing.' },
    applyType: { type: 'string', enum: ['always', 'specific'] },
    description: { type: 'string' },
    globs: { type: 'array', items: { type: 'string' } },
    body: { type: 'string' },
  },
  required: ['id', 'applyType', 'description', 'globs', 'body'],
  additionalProperties: true,
}

/**
 * @param {'schema' | 'create'} style
 * @param {() => unknown} factory
 * @param {string} typeSymbol
 * @param {unknown} [jsonSchema]
 */
function codec(style, factory, typeSymbol, jsonSchema) {
  if (style === 'schema') {
    return { mode: 'strict', typeSymbol, schema: factory() }
  }
  return {
    mode: 'strict',
    typeSymbol,
    create: factory,
    ...(jsonSchema === undefined ? {} : { jsonSchema }),
  }
}

function methodSpecs(style) {
  return {
    'projectRules/delete': {
      service: 'projectRules',
      description: 'Delete one rule file.',
      invocation: { kind: 'direct' },
      parameters: [
        {
          name: 'workspaceRoot',
          description: 'absolute workspace root, or undefined to use default.',
          source: 'json',
          acceptsUndefined: true,
          codec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/delete:workspaceRoot`, { type: 'string' }),
          strictCodec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/delete:workspaceRoot`, { type: 'string' }),
        },
        {
          name: 'id',
          description: 'rule id.',
          source: 'json',
          codec: codec(style, ruleId, `${PACKAGE}#projectRules/delete:id`, { type: 'string' }),
          strictCodec: codec(style, ruleId, `${PACKAGE}#projectRules/delete:id`, { type: 'string' }),
        },
      ],
      result: {
        ...codec(style, deleteResult, `${PACKAGE}#projectRules/delete:result`, {
          type: 'object',
          properties: { ok: { type: 'boolean', const: true } },
          required: ['ok'],
          additionalProperties: true,
        }),
        description: '`{ ok: true }` when removed.',
      },
      sourceLocation: { file: 'src/remote.ts', line: 145, column: 9 },
    },
    'projectRules/list': {
      service: 'projectRules',
      description: 'List every valid rule under the workspace rules root.',
      invocation: { kind: 'direct' },
      parameters: [
        {
          name: 'workspaceRoot',
          description: 'absolute workspace root (session cwd), or undefined to use default.',
          source: 'json',
          acceptsUndefined: true,
          codec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/list:workspaceRoot`, { type: 'string' }),
          strictCodec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/list:workspaceRoot`, { type: 'string' }),
        },
      ],
      result: {
        ...codec(style, ruleList, `${PACKAGE}#projectRules/list:result`, {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              applyType: { type: 'string', enum: ['always', 'specific', 'inactive'] },
              description: { type: 'string' },
              globs: { type: 'array', items: { type: 'string' } },
            },
            required: ['id', 'applyType', 'description', 'globs'],
            additionalProperties: true,
          },
        }),
        description: 'list rows sorted by id.',
      },
      sourceLocation: { file: 'src/remote.ts', line: 71, column: 9 },
    },
    'projectRules/read': {
      service: 'projectRules',
      description: 'Read one rule by id.',
      invocation: { kind: 'direct' },
      parameters: [
        {
          name: 'workspaceRoot',
          description: 'absolute workspace root, or undefined to use default.',
          source: 'json',
          acceptsUndefined: true,
          codec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/read:workspaceRoot`, { type: 'string' }),
          strictCodec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/read:workspaceRoot`, { type: 'string' }),
        },
        {
          name: 'id',
          description: 'rule id.',
          source: 'json',
          codec: codec(style, ruleId, `${PACKAGE}#projectRules/read:id`, { type: 'string' }),
          strictCodec: codec(style, ruleId, `${PACKAGE}#projectRules/read:id`, { type: 'string' }),
        },
      ],
      result: {
        ...codec(style, ruleDetail, `${PACKAGE}/types#RuleDetail`, ruleDetailJson),
        description: 'full detail.',
      },
      sourceLocation: { file: 'src/remote.ts', line: 83, column: 9 },
    },
    'projectRules/write': {
      service: 'projectRules',
      description: 'Create or update a rule file; optionally rename when `previousId` differs.',
      invocation: { kind: 'direct' },
      parameters: [
        {
          name: 'workspaceRoot',
          description: 'absolute workspace root, or undefined to use default.',
          source: 'json',
          acceptsUndefined: true,
          codec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/write:workspaceRoot`, { type: 'string' }),
          strictCodec: codec(style, optionalWorkspaceRoot, `${PACKAGE}#projectRules/write:workspaceRoot`, { type: 'string' }),
        },
        {
          name: 'input',
          description: 'write payload.',
          source: 'json',
          codec: codec(style, ruleWriteInput, `${PACKAGE}/types#RuleWriteInput`, ruleWriteJson),
          strictCodec: codec(style, ruleWriteInputStrict, `${PACKAGE}/types#RuleWriteInput`, {
            ...ruleWriteJson,
            additionalProperties: false,
          }),
        },
      ],
      result: {
        ...codec(style, ruleDetail, `${PACKAGE}/types#RuleDetail`, ruleDetailJson),
        description: 'the stored detail.',
      },
      sourceLocation: { file: 'src/remote.ts', line: 95, column: 9 },
    },
  }
}

function protocolVersion() {
  try {
    return require('@deepseek-ai/dsh-typert-protocol/package.json').version ?? '0.0.0'
  } catch {
    return '0.0.0'
  }
}

function versionAtLeast(version, major, minor) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version)
  if (match === null) return false
  const gotMajor = Number(match[1])
  const gotMinor = Number(match[2])
  return gotMajor > major || (gotMajor === major && gotMinor >= minor)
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
    // Protocol may be absent in a custom profile; the host face still exports a manifest.
  }
  return undefined
}

function manualInvocations(style) {
  return Object.entries(methodSpecs(style)).map(([endpoint, definition]) => {
    const separator = endpoint.indexOf('/')
    return {
      ...definition,
      id: `${PACKAGE}#${endpoint}`,
      namespace: endpoint.slice(0, separator),
      method: endpoint.slice(separator + 1),
      parameters: definition.parameters.map(parameter => ({
        ...parameter,
        wire: parameter.name,
      })),
    }
  })
}

const createTypertRemoteInfo = await loadCreateTypertRemoteInfo()
const version = protocolVersion()
const modern = createTypertRemoteInfo !== undefined
const style = modern || versionAtLeast(version, 0, 2) ? 'create' : 'schema'
const remote = modern
  ? createTypertRemoteInfo({ package: PACKAGE, methods: methodSpecs('create') }, z)
  : undefined

export const TYPERT = {
  package: PACKAGE,
  face: 'host',
  schemas: [],
  get invocations() {
    return remote === undefined ? manualInvocations(style) : remote.descriptors
  },
  model: {
    services: [],
    events: [],
    objects: [],
  },
}
