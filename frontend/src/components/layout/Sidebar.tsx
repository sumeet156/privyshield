import {
  FileText,
  FolderSearch,
  History,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import type { WorkspaceView } from '../../types/workspace'

type SidebarProps = {
  view: WorkspaceView
  onNavigate: (view: WorkspaceView) => void
  detectionCount: number
  categoryCount: number
  redactedCount: number
  riskLevel: string
}

export function Sidebar({
  view,
  onNavigate,
  detectionCount,
  categoryCount,
  redactedCount,
  riskLevel,
}: SidebarProps) {
  const items = [
    { id: 'document' as const, label: 'Document', icon: FileText },
    { id: 'preview' as const, label: 'Redaction Preview', icon: FolderSearch },
    { id: 'rules' as const, label: 'Detection Rules', icon: SlidersHorizontal },
    { id: 'audit' as const, label: 'Audit Trail', icon: History },
  ]

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand__icon" aria-label="PrivyShield" title="PrivyShield">
          <ShieldCheck size={20} />
        </div>
        <div><strong>PrivyShield</strong><span>Local PDF protection</span></div>
      </div>
      <nav className="sidebar__nav" aria-label="Workspace sections">
        {items.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            className={`sidebar__item${view === id ? ' sidebar__item--active' : ''}`}
            aria-label={label}
            title={label}
            onClick={() => onNavigate(id)}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </nav>
      <div className="scan-summary">
        <span>Scan summary</span>
        <dl>
          <div><dt>Total findings</dt><dd>{detectionCount}</dd></div>
          <div><dt>Categories</dt><dd>{categoryCount}</dd></div>
          <div><dt>Redacted</dt><dd>{redactedCount}</dd></div>
          <div><dt>Risk level</dt><dd><b>{riskLevel}</b></dd></div>
        </dl>
      </div>
    </aside>
  )
}
