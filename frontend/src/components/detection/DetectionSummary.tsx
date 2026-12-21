import { getDetectionColor } from '../pdf/PDFHighlightLayer'

type DetectionSummaryProps = {
  total: number
  selected: number
  categoryCounts: Map<string, number>
  selectedCategoryCounts: Map<string, number>
  onSelectAll: () => void
  onDeselectAll: () => void
  onSelectCategory: (type: string, selected: boolean) => void
}

export function DetectionSummary({
  total,
  selected,
  categoryCounts,
  selectedCategoryCounts,
  onSelectAll,
  onDeselectAll,
  onSelectCategory,
}: DetectionSummaryProps) {
  return (
    <section className="detection-summary" aria-label="Detection selection summary">
      <div className="detection-summary__actions">
        <span>{selected} selected / {total}</span>
        <div>
          <button type="button" onClick={onSelectAll} disabled={total === 0}>Select all</button>
          <button type="button" onClick={onDeselectAll} disabled={selected === 0}>Clear</button>
        </div>
      </div>
      {categoryCounts.size > 0 && (
        <div className="category-counts">
          {[...categoryCounts.entries()].map(([type, count]) => (
            <label key={type} className="category-count">
              <input
                type="checkbox"
                checked={selectedCategoryCounts.get(type) === count}
                aria-label={`Select all ${type} detections`}
                onChange={(event) => onSelectCategory(type, event.target.checked)}
              />
              <i
                className="category-count__dot"
                style={{ backgroundColor: getDetectionColor(type) }}
                aria-hidden="true"
              />
              <span>{type.replaceAll('_', ' ')}</span>
              <b>{count}</b>
            </label>
          ))}
        </div>
      )}
    </section>
  )
}
