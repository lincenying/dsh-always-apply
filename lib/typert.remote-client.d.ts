import type { RuleDetail, RuleListItem, RuleWriteInput } from '@lincenying/dsh-always-apply/types'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespace$70726f6a65637452756c6573 {
    delete: (workspaceRoot: string | undefined, id: string) => Promise<{ ok: true }>
    list: (workspaceRoot?: string) => Promise<RuleListItem[]>
    read: (workspaceRoot: string | undefined, id: string) => Promise<RuleDetail>
    write: (workspaceRoot: string | undefined, input: RuleWriteInput) => Promise<RuleDetail>
  }
}

declare const TYPERT_REMOTE: unknown
export default TYPERT_REMOTE
