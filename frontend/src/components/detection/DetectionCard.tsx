import { Check } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { PDFDetection } from '../../types/detection'
import { getDetectionColor } from '../pdf/PDFHighlightLayer'

type DetectionCardProps = {
  detection: PDFDetection
  focused: boolean
  onToggle: (id: string) => void
  onFocus: (detection: PDFDetection) => void
}

export function DetectionCard({
  detection,
  focused,
  onToggle,
  onFocus,
}: DetectionCardProps) {
  const color = getDetectionColor(detection.type)
  const sourceLabel = detection.source === 'REGEX'
    ? 'Regex'
    : detection.source === 'NLP'
      ? 'NLP'
      : 'Custom'

  return (
    <article
      className={`detection-card${focused ? ' detection-card--focused' : ''}`}
      style={{ '--category-color': color } as CSSProperties}
    >
      <label className="detection-card__select">
        <input
          type="checkbox"
          checked={detection.selected}
          onChange={() => onToggle(detection.id)}
          aria-label={`Select ${detection.type} detection on page ${detection.pageNumber}`}
        />
        <span className="checkmark"><Check size={12} /></span>
      </label>
      <button
        type="button"
        className="detection-card__body"
        onClick={() => onFocus(detection)}
        aria-label={`View ${detection.type} detection on page ${detection.pageNumber}`}
      >
        <div className="detection-card__topline">
          <span className="category-badge">{detection.type.replaceAll('_', ' ')}</span>
          <span className="page-badge">Page {detection.pageNumber}</span>
        </div>
        <strong className="detection-card__value">{detection.value}</strong>
        <div className="detection-card__meta">
          <span>{sourceLabel}</span>
          {typeof detection.confidence === 'number' && (
            <span>{Math.round(detection.confidence * 100)}% confidence</span>
          )}
        </div>
      </button>
    </article>
  )
}
