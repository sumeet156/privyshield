export type WorkspaceView = 'document' | 'preview' | 'rules' | 'audit'

export type AuditEntry = {
  id: number
  description: string
  time: string
}
