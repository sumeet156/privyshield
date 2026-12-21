import { useMemo } from 'react'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import type { DetectionState, PDFDetection } from '../../types/detection'
import { DetectionCard } from './DetectionCard'
import { DetectionSummary } from './DetectionSummary'

type DetectionPanelProps = {
  detections: PDFDetection[]
  state: DetectionState
  focusedId?: string
  onToggle: (id: string) => void
  onFocus: (detection: PDFDetection) => void
  onSelectAll: () => void
  onDeselectAll: () => void
  onSelectCategory: (type: string, selected: boolean) => void
  onRescan?: () => void
}

export function DetectionPanel({
  detections,
  state,
  focusedId,
  onToggle,
  onFocus,
  onSelectAll,
  onDeselectAll,
  onSelectCategory,
  onRescan,
}: DetectionPanelProps) {
  const selectedCount = detections.filter(({ selected }) => selected).length
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>()
    detections.forEach(({ type }) => counts.set(type, (counts.get(type) ?? 0) + 1))
    return counts
  }, [detections])
  const selectedCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>()
    detections
      .filter(({ selected }) => selected)
      .forEach(({ type }) => counts.set(type, (counts.get(type) ?? 0) + 1))
    return counts
  }, [detections])

  return (
    <aside className="detection-panel" aria-label="Detected PII">
      <div className="detection-panel__header">
        <div>
          <span>PII review</span>
          <h2>Detected PII</h2>
        </div>
        <b>{detections.length}</b>
      </div>
      <DetectionSummary
        total={detections.length}
        selected={selectedCount}
        categoryCounts={categoryCounts}
        selectedCategoryCounts={selectedCategoryCounts}
        onSelectAll={onSelectAll}
        onDeselectAll={onDeselectAll}
        onSelectCategory={onSelectCategory}
      />
      {state.kind === 'loading' && (
        <div className="detection-message" role="status">Detecting PII using the configured backend…</div>
      )}
      {state.kind === 'error' && (
        <div className="detection-message detection-message--error" role="alert">
          <ShieldAlert size={18} />
          <p>{state.message}</p>
          {onRescan && <button type="button" onClick={onRescan}>Try again</button>}
        </div>
      )}
      {state.kind === 'empty' && (
        <div className="detection-message">
          <ShieldCheck size={20} />
          <p>No PII was reported by the detection service.</p>
          {onRescan && <button type="button" onClick={onRescan}>Rescan</button>}
        </div>
      )}
      {state.kind === 'partial' && (
        <div className="detection-message detection-message--partial" role="status">
          <ShieldAlert size={18} />
          <p>Partial detection results{state.message ? `: ${state.message}` : '.'} Review the available findings carefully.</p>
        </div>
      )}
      {state.kind === 'no_text' && (
        <div className="detection-message detection-message--partial" role="status">
          <ShieldAlert size={18} />
          <p>
            No extractable text was found. OCR is not available, so scanned or
            image-only pages could not be checked.{state.message ? ` ${state.message}` : ''}
          </p>
        </div>
      )}
      {state.kind === 'idle' && (
        <div className="detection-message">
          <ShieldCheck size={20} />
          <p>Upload a PDF and run detection to review any findings.</p>
        </div>
      )}
      {(state.kind === 'success' || state.kind === 'partial') && detections.length > 0 && (
        <div className="detection-list">
          {detections.map((detection) => (
            <DetectionCard
              key={detection.id}
              detection={detection}
              focused={focusedId === detection.id}
              onToggle={onToggle}
              onFocus={onFocus}
            />
          ))}
          {onRescan && (
            <button type="button" className="detection-rescan" onClick={onRescan}>
              Rescan original PDF
            </button>
          )}
        </div>
      )}
      <div className="privacy-note">
        <ShieldCheck size={14} />
        <span>Detection sends this PDF to the configured API. Default is local.</span>
      </div>
    </aside>
  )
}
