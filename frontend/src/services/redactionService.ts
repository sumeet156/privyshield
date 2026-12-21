import type { PDFDetection } from '../types/detection'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000')
  .replace(/\/+$/, '')

export async function redactPDF(
  file: File,
  detections: PDFDetection[],
): Promise<Blob> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('detections', JSON.stringify(detections))

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/api/v1/pdf/redact`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(60000),
    })
  } catch {
    throw new Error('The local redaction service could not be reached.')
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
  return blob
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
