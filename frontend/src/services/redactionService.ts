import type { PDFDetection } from '../types/detection'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000')
  .replace(/\/+$/, '')

export type RedactionResult = {
  blob: Blob
  redactedCount: number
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
    throw new Error(`PDF redaction failed (HTTP ${response.status}).`)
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
