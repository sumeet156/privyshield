import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { loadMock, inspectMock } = vi.hoisted(() => ({
  loadMock: vi.fn(),
  inspectMock: vi.fn(),
}))
vi.mock('../services/pdfService', () => ({
  loadPDFDocument: loadMock,
  inspectPDFOnBackend: inspectMock,
}))

import { usePDFDocument } from './usePDFDocument'

const documentInfo = {
  fileName: 'fixture.pdf',
  fileSize: 10,
  pageCount: 1,
  pages: [
    {
      pageNumber: 1,
      width: 612,
      height: 792,
      rotation: 0,
      viewBox: [0, 0, 612, 792] as [number, number, number, number],
      text: 'fixture',
    },
  ],
  encrypted: false,
}

describe('usePDFDocument', () => {
  beforeEach(() => {
    loadMock.mockReset()
    inspectMock.mockReset()
    inspectMock.mockResolvedValue(true)
  })

  it('retains the original File while open and clears all document state on reset', async () => {
    const pdfDocument = {
      loadingTask: { destroy: vi.fn().mockResolvedValue(undefined) },
    }
    loadMock.mockResolvedValue({ documentInfo, pdfDocument })
    const file = new File(['pdf bytes'], 'fixture.pdf', { type: 'application/pdf' })
    const { result } = renderHook(() => usePDFDocument())

    await act(async () => result.current.openFile(file))
    expect(result.current.originalFile).toBe(file)
    expect(result.current.pdfDocument).toBe(pdfDocument)
    expect(result.current.loadingState.kind).toBe('ready')

    act(() => result.current.reset())
    expect(result.current.originalFile).toBeNull()
    expect(result.current.documentInfo).toBeNull()
    expect(result.current.pdfDocument).toBeNull()
    expect(result.current.loadingState.kind).toBe('idle')
    expect(pdfDocument.loadingTask.destroy).toHaveBeenCalledOnce()
  })

  it('rejects invalid files without posting them to the backend', async () => {
    const { result } = renderHook(() => usePDFDocument())
    await act(async () => {
      await result.current.openFile(
        new File(['text'], 'notes.txt', { type: 'text/plain' }),
      )
    })

    expect(result.current.loadingState).toEqual({
      kind: 'error',
      message: 'Only PDF files are supported.',
    })
    expect(loadMock).not.toHaveBeenCalled()
    expect(inspectMock).not.toHaveBeenCalled()
  })
})
