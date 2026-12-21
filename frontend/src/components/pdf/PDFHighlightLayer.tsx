import type { PDFDetection } from '../../types/detection'
import type { ViewportLike } from '../../utils/pdfCoordinates'
import { toViewportRect } from '../../utils/pdfCoordinates'

type PDFHighlightLayerProps = {
  detections: PDFDetection[]
  pageNumber: number
  pageHeight: number
  viewBox: [number, number, number, number]
  viewport: ViewportLike
  focusedId?: string
  onFocus: (detection: PDFDetection) => void
}

const categoryColors: Record<string, string> = {
  PERSON: '#f59e0b',
  NAME: '#f59e0b',
  EMAIL: '#fb7185',
  EMAIL_ADDRESS: '#fb7185',
  PHONE: '#38bdf8',
  PHONE_NUMBER: '#38bdf8',
  AADHAAR: '#a78bfa',
  AADHAAR_NUMBER: '#a78bfa',
  PAN: '#c084fc',
  PAN_NUMBER: '#c084fc',
  LOCATION: '#34d399',
  ADDRESS: '#34d399',
  ORGANIZATION: '#fbbf24',
  BANK_ACCOUNT: '#60a5fa',
  IFSC: '#2dd4bf',
}

export function getDetectionColor(type: string): string {
  return categoryColors[type.toUpperCase()] ?? '#f97316'
}

export function PDFHighlightLayer({
  detections,
  pageNumber,
  pageHeight,
  viewBox,
  viewport,
  focusedId,
  onFocus,
}: PDFHighlightLayerProps) {
  const regions = detections
    .filter((detection) => detection.pageNumber === pageNumber)
    .flatMap((detection) =>
      detection.bboxes.map((bbox, index) => ({
        detection,
        index,
        rect: toViewportRect(bbox, pageHeight, viewport, viewBox),
      })),
    )

  return (
    <svg
      className="pdf-highlight-layer"
      width={viewport.width}
      height={viewport.height}
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      aria-label={`Detection highlights on page ${pageNumber}`}
    >
      {regions.map(({ detection, index, rect }) => {
        const color = getDetectionColor(detection.type)
        const focused = detection.id === focusedId
        return (
          <rect
            key={`${detection.id}-${index}`}
            x={rect.left}
            y={rect.top}
            width={rect.width}
            height={rect.height}
            rx={2}
            fill={color}
            fillOpacity={detection.selected ? 0.38 : 0.19}
            stroke={color}
            strokeWidth={focused ? 3 : detection.selected ? 2 : 1}
            className={focused ? 'pdf-highlight pdf-highlight--focused' : 'pdf-highlight'}
            role="button"
            tabIndex={0}
            aria-label={`${detection.type} detection on page ${pageNumber}`}
            onClick={() => onFocus(detection)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onFocus(detection)
              }
            }}
          />
        )
      })}
    </svg>
  )
}
