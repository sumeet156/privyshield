import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../types/detection'

const { detectMock } = vi.hoisted(() => ({ detectMock: vi.fn() }))
vi.mock('../services/detectionService', () => ({ detectPDF: detectMock }))

import { usePDFDetection } from './usePDFDetection'

const detectionFixture: PDFDetection[] = [
  {
    id: 'email-1',
    type: 'EMAIL',
    value: 'alex@example.test',
    pageNumber: 1,
    bboxes: [{ x0: 10, y0: 20, x1: 100, y1: 32 }],
    source: 'REGEX',
    selected: false,
  },
  {
    id: 'email-2',
    type: 'EMAIL',
    value: 'sam@example.test',
    pageNumber: 2,
    bboxes: [{ x0: 12, y0: 50, x1: 102, y1: 62 }],
    source: 'REGEX',
    selected: false,
  },
  {
    id: 'person-1',
    type: 'PERSON',
    value: 'Taylor',
    pageNumber: 2,
    bboxes: [{ x0: 12, y0: 70, x1: 58, y1: 82 }],
    confidence: 0.88,
    source: 'NLP',
    selected: false,
  },
]

describe('usePDFDetection', () => {
  beforeEach(() => {
    detectMock.mockReset()
  })

  it('reports loading and populates actual service results', async () => {
    let resolveRequest: (value: { detections: PDFDetection[]; processing_status: string }) => void =
      () => undefined
    detectMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve
      }),
    )
    const { result } = renderHook(() => usePDFDetection())

    act(() => {
      void result.current.runDetection(
        new File(['pdf'], 'document.pdf', { type: 'application/pdf' }),
      )
    })
    expect(result.current.state.kind).toBe('loading')

    act(() => resolveRequest({ detections: detectionFixture, processing_status: 'success' }))
    await waitFor(() => expect(result.current.state.kind).toBe('success'))
    expect(result.current.detections).toHaveLength(3)
    expect(result.current.detections.every(({ selected }) => !selected)).toBe(true)
  })

  it('supports individual, category, all and clear selection without mutating API results', async () => {
    detectMock.mockResolvedValue({
      detections: detectionFixture,
      processing_status: 'success',
    })
    const { result } = renderHook(() => usePDFDetection())
    await act(async () => {
      await result.current.runDetection(
        new File(['pdf'], 'document.pdf', { type: 'application/pdf' }),
      )
    })

    act(() => result.current.toggleDetection('email-1'))
    expect(result.current.selectedIds.has('email-1')).toBe(true)
    act(() => result.current.toggleDetection('email-1'))
    expect(result.current.selectedIds.has('email-1')).toBe(false)
    act(() => result.current.toggleDetection('email-1'))
    act(() => result.current.selectCategory('EMAIL', true))
    expect(result.current.selectedIds).toEqual(new Set(['email-1', 'email-2']))
    act(() => result.current.selectCategory('EMAIL', false))
    expect(result.current.selectedIds.size).toBe(0)
    act(() => result.current.selectAll())
    expect(result.current.selectedDetections).toHaveLength(3)
    expect(detectionFixture.every(({ selected }) => !selected)).toBe(true)
    act(() => result.current.clear())
    expect(result.current.detections).toEqual([])
    expect(result.current.state.kind).toBe('idle')
  })

  it('keeps partial results visible and reports backend failure without fake results', async () => {
    detectMock.mockResolvedValueOnce({
      detections: detectionFixture.slice(0, 1),
      processing_status: 'partial',
    })
    const { result } = renderHook(() => usePDFDetection())
    await act(async () => {
      await result.current.runDetection(
        new File(['pdf'], 'document.pdf', { type: 'application/pdf' }),
      )
    })
    expect(result.current.state.kind).toBe('partial')
    expect(result.current.detections).toHaveLength(1)

    detectMock.mockRejectedValueOnce(new Error('backend unavailable'))
    await act(async () => {
      await result.current.runDetection(
        new File(['pdf'], 'document.pdf', { type: 'application/pdf' }),
      )
    })
    expect(result.current.state).toEqual({
      kind: 'error',
      message: 'backend unavailable',
    })
    expect(result.current.detections).toEqual([])
  })

  it('rejects detections whose page number exceeds the open document', async () => {
    detectMock.mockResolvedValue({
      detections: detectionFixture,
      processing_status: 'success',
    })
    const { result } = renderHook(() => usePDFDetection())

    await act(async () => {
      await result.current.runDetection(
        new File(['pdf'], 'document.pdf', { type: 'application/pdf' }),
        1,
      )
    })

    expect(result.current.state).toEqual({
      kind: 'error',
      message: 'The detection service returned a page outside this PDF.',
    })
    expect(result.current.detections).toEqual([])
  })
})
