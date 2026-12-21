import type {
  DetectionResponse,
  DetectionSource,
  PDFDetection,
  PDFRect,
} from '../types/detection'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000')
  .replace(/\/+$/, '')

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readRect(value: unknown): PDFRect | null {
  if (!isRecord(value)) return null
  const x0 = value.x0
  const y0 = value.y0
  const x1 = value.x1
  const y1 = value.y1
  if (
    typeof x0 !== 'number' ||
    typeof y0 !== 'number' ||
    typeof x1 !== 'number' ||
    typeof y1 !== 'number' ||
    ![x0, y0, x1, y1].every(Number.isFinite) ||
    x1 <= x0 ||
    y1 <= y0
  ) {
    return null
  }
  return { x0, y0, x1, y1 }
}

function readSource(value: unknown): DetectionSource | null {
  if (typeof value !== 'string') return null
  const source = value.toUpperCase()
  if (source === 'REGEX' || source === 'NLP' || source === 'CUSTOM') {
    return source
  }
  return null
}

function readDetection(value: unknown): PDFDetection | null {
  if (!isRecord(value)) return null
  const id = value.id
  const type = value.type ?? value.entity_type
  const detectedValue = value.value
  const pageNumber = value.pageNumber ?? value.page_number
  const source = readSource(value.source)
  const rawRects = value.bboxes ?? value.bbox ?? value.bounding_boxes
  const rectValues = Array.isArray(rawRects) ? rawRects : [rawRects]
  const parsedBboxes = rectValues.map(readRect)
  const confidence = value.confidence

  if (
    typeof id !== 'string' ||
    typeof type !== 'string' ||
    typeof detectedValue !== 'string' ||
    typeof pageNumber !== 'number' ||
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    source === null ||
    parsedBboxes.length === 0 ||
    parsedBboxes.some((bbox) => bbox === null) ||
    (confidence !== undefined &&
      (typeof confidence !== 'number' ||
        !Number.isFinite(confidence) ||
        confidence < 0 ||
        confidence > 1))
  ) {
    return null
  }

  const bboxes = parsedBboxes.filter((bbox): bbox is PDFRect => bbox !== null)
  return {
    id,
    type,
    value: detectedValue,
    pageNumber,
    bboxes,
    source,
    ...(typeof confidence === 'number' ? { confidence } : {}),
    selected: false,
  }
}

export function parseDetectionResponse(value: unknown): DetectionResponse {
  if (!isRecord(value) || !Array.isArray(value.detections)) {
    throw new Error('The detection service returned an invalid response.')
  }

  const detections = value.detections.map(readDetection)
  if (detections.some((detection) => detection === null)) {
    throw new Error('The detection service returned an invalid detection.')
  }
  const parsed: PDFDetection[] = []
  for (const detection of detections) {
    if (detection) parsed.push(detection)
  }
  const ids = new Set(parsed.map((detection) => detection.id))
  if (ids.size !== parsed.length) {
    throw new Error('The detection service returned duplicate detection IDs.')
  }

  return {
    detections: parsed,
    processing_status:
      typeof value.processing_status === 'string'
        ? value.processing_status
        : 'success',
  }
}

export async function detectPDF(file: File): Promise<DetectionResponse> {
  const formData = new FormData()
  formData.append('file', file)

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/api/v1/pdf/detect`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(60000),
    })
  } catch {
    throw new Error('The local detection service could not be reached.')
  }

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'PDF detection is not available on the backend yet. Keep the document open and try again after the detection service is installed.',
      )
    }
    throw new Error(`PDF detection failed (HTTP ${response.status}).`)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new Error('The detection service returned an unreadable response.')
  }
  return parseDetectionResponse(body)
}
