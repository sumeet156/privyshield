import type { PDFDetection } from '../types/detection'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000')
  .replace(/\/+$/, '')

export type RedactionResult = {
  blob: Blob
  redactedCount: number
}

const redactionErrorFallbacks: Record<number, string> = {
  400: 'The redaction request was rejected.',
  413: 'The PDF exceeds the backend upload size limit.',
  422: 'The redaction request could not be validated.',
  500: 'The backend could not complete redaction.',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function safeErrorMessage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const message = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (
    !message ||
    /traceback \(most recent call last\)|\bFile .+, line \d+|\bat \S+ \([^)]*:\d+:\d+\)/i.test(
      message,
    )
  ) {
    return undefined
  }
  return message.slice(0, 400)
}

function readErrorDetail(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined
  const detail = body.detail
  const message = safeErrorMessage(detail)
  if (message) return message
  if (!Array.isArray(detail)) return undefined

  const messages = detail.flatMap((entry) => {
    if (!isRecord(entry)) return []
    const entryMessage = safeErrorMessage(entry.msg)
    if (!entryMessage) return []
    const location = Array.isArray(entry.loc)
      ? entry.loc
          .filter(
            (part): part is string | number =>
              typeof part === 'string' || typeof part === 'number',
          )
          .slice(1)
          .map(String)
          .join('.')
      : ''
    return [location ? `${location}: ${entryMessage}` : entryMessage]
  })

  return messages.length > 0 ? messages.join('; ').slice(0, 400) : undefined
}

async function redactionErrorMessage(response: Response): Promise<string> {
  const prefix = `PDF redaction failed (HTTP ${response.status})`
  let detail: string | undefined
  try {
    const body = await response.text()
    if (body.trim()) {
      const parsedBody: unknown = JSON.parse(body)
      detail = readErrorDetail(parsedBody)
    }
  } catch {
    detail = undefined
  }

  const fallback = redactionErrorFallbacks[response.status]
  const message = detail ?? fallback
  return message ? `${prefix}: ${message}` : `${prefix}.`
}

export async function redactPDF(
  file: File,
  detections: PDFDetection[],
): Promise<RedactionResult> {
  const formData = new FormData()
  formData.append('file', file)
  const selectedDetections = detections.map((detection) => ({
    id: detection.id,
    type: detection.type,
    value: detection.value,
    page_number: detection.pageNumber,
    bboxes: detection.bboxes.map(({ x0, y0, x1, y1 }) => ({
      x0,
      y0,
      x1,
      y1,
    })),
  }))
  formData.append('selected_detections', JSON.stringify(selectedDetections))

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/api/v1/pdf/redact`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(60000),
    })
  } catch {
    throw new Error('The configured redaction service could not be reached.')
  }

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error('PDF redaction is not available on the backend yet.')
    }
    throw new Error(await redactionErrorMessage(response))
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/pdf')) {
    throw new Error('The redaction service did not return a PDF file.')
  }
  const blob = await response.blob()
  if (blob.size === 0) throw new Error('The redaction service returned an empty PDF.')
  const header = new Uint8Array(await blob.slice(0, 5).arrayBuffer())
  if (String.fromCharCode(...header) !== '%PDF-') {
    throw new Error('The redaction service returned an invalid PDF file.')
  }
  const countHeader = response.headers.get('x-redacted-detection-count')
  const redactedCount = Number(countHeader)
  if (
    countHeader === null ||
    !Number.isInteger(redactedCount) ||
    redactedCount !== detections.length
  ) {
    throw new Error('The redaction service returned an invalid redaction count.')
  }
  return { blob, redactedCount }
}

export function getRedactedFilename(originalName: string): string {
  const basename = originalName.replace(/\.pdf$/i, '')
  return `${basename}_redacted.pdf`
}

export function downloadPDF(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
}
