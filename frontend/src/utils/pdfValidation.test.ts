import { describe, expect, it } from 'vitest'
import {
  MAX_PDF_SIZE_BYTES,
  validatePDFFile,
} from './pdfValidation'

describe('validatePDFFile', () => {
  it('accepts a PDF file within the size limit', () => {
    const file = new File(['pdf'], 'document.pdf', {
      type: 'application/pdf',
    })

    expect(validatePDFFile(file)).toBeNull()
  })

  it('rejects a non-PDF file', () => {
    const file = new File(['text'], 'document.txt', { type: 'text/plain' })

    expect(validatePDFFile(file)).toBe('Only PDF files are supported.')
  })

  it('rejects an oversized PDF', () => {
    const file = new File([new Uint8Array(MAX_PDF_SIZE_BYTES + 1)], 'large.pdf', {
      type: 'application/pdf',
    })

    expect(validatePDFFile(file)).toBe(
      'The PDF exceeds the 10 MB size limit.',
    )
  })

  it('rejects an empty PDF', () => {
    const file = new File([], 'empty.pdf', { type: 'application/pdf' })

    expect(validatePDFFile(file)).toBe('The selected PDF is empty.')
  })
})
