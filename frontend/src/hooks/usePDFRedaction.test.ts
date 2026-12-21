import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../types/detection'

const { redactMock, downloadMock } = vi.hoisted(() => ({
  redactMock: vi.fn(),
  downloadMock: vi.fn(),
}))
vi.mock('../services/redactionService', () => ({
  redactPDF: redactMock,
  downloadPDF: downloadMock,
  getRedactedFilename: (name: string) => name.replace(/\.pdf$/i, '') + '_redacted.pdf',
}))

import { usePDFRedaction } from './usePDFRedaction'

const detection: PDFDetection = {
  id: 'pii-1',
  type: 'EMAIL',
  value: 'alex@example.test',
  pageNumber: 1,
  bboxes: [{ x0: 1, y0: 2, x1: 9, y1: 5 }],
  source: 'REGEX',
  selected: true,
}

describe('usePDFRedaction', () => {
  beforeEach(() => {
    redactMock.mockReset()
    downloadMock.mockReset()
  })

  it('reports success and downloads only after the backend returns a PDF blob', async () => {
    const blob = new Blob(['%PDF-redacted'], { type: 'application/pdf' })
    redactMock.mockResolvedValue({ blob, redactedCount: 1 })
    const { result } = renderHook(() => usePDFRedaction())

    await act(async () => {
      await result.current.applyRedaction(
        new File(['original'], 'file.pdf', { type: 'application/pdf' }),
        [detection],
      )
    })

    expect(result.current.state).toEqual({
      kind: 'success',
      redactedCount: 1,
      filename: 'file_redacted.pdf',
    })
    expect(downloadMock).toHaveBeenCalledWith(blob, 'file_redacted.pdf')
  })

  it('surfaces backend errors without success status or download', async () => {
    redactMock.mockRejectedValue(new Error('redaction endpoint unavailable'))
    const { result } = renderHook(() => usePDFRedaction())

    await act(async () => {
      await result.current.applyRedaction(
        new File(['original'], 'file.pdf', { type: 'application/pdf' }),
        [detection],
      )
    })

    expect(result.current.state).toEqual({
      kind: 'error',
      message: 'redaction endpoint unavailable',
    })
    expect(downloadMock).not.toHaveBeenCalled()
  })
})
