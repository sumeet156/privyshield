import type { DetectionState, PDFDetection } from '../../types/detection'
import type { AuditEntry } from '../../types/workspace'

export function RulesView({
  state,
  detections,
}: {
  state: DetectionState
  detections: PDFDetection[]
}) {
  const types = [...new Set(detections.map(({ type }) => type))]
  return (
    <section className="info-view">
      <span className="info-view__eyebrow">Detection Rules</span>
      <h1>Review the scan configuration</h1>
      <p>
        Detection rules and PII categories are provided by the configured
        backend. The frontend displays only detections returned by that service.
      </p>
      <div className="info-view__card">
        <strong>Detection service status</strong>
        <span>{state.kind === 'error' ? state.message : state.kind}</span>
      </div>
      <div className="info-view__card">
        <strong>Categories returned for this document</strong>
        <span>{types.length ? types.join(', ') : 'No categories returned'}</span>
      </div>
    </section>
  )
}

export function AuditView({ entries }: { entries: AuditEntry[] }) {
  return (
    <section className="info-view">
      <span className="info-view__eyebrow">Session only</span>
      <h1>Audit Trail</h1>
      <p>Activity is held in memory for this session and is not persisted.</p>
      {entries.length === 0 ? (
        <div className="info-view__card">No activity has been recorded yet.</div>
      ) : (
        <ol className="audit-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <span>{entry.description}</span>
              <time>{entry.time}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
