export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024
export const MAX_PDF_PAGES = 50

export function validatePDFFile(file: File): string | null {
  const hasPDFExtension = file.name.toLowerCase().endsWith('.pdf')
  const hasPDFMimeType =
    file.type === 'application/pdf' || file.type === 'application/x-pdf'

  if (!hasPDFExtension || (!hasPDFMimeType && file.type !== '')) {
    return 'Only PDF files are supported.'
  }
  if (file.size === 0) {
    return 'The selected PDF is empty.'
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return 'The PDF exceeds the 10 MB size limit.'
  }
  return null
}
