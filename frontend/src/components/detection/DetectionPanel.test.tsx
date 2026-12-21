import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../../types/detection'
import { DetectionPanel } from './DetectionPanel'

const detections: PDFDetection[] = [
  {
    id: 'email-1',
    type: 'EMAIL',
    value: 'alex@example.test',
    pageNumber: 1,
    bboxes: [{ x0: 1, y0: 2, x1: 20, y1: 8 }],
    source: 'REGEX',
    selected: false,
  },
  {
    id: 'person-1',
    type: 'PERSON',
    value: 'Taylor',
    pageNumber: 2,
    bboxes: [{ x0: 5, y0: 12, x1: 30, y1: 20 }],
    confidence: 0.9,
    source: 'NLP',
    selected: true,
  },
]

describe('DetectionPanel', () => {
  it('renders actual finding cards, categories, confidence and page references', () => {
    render(
      <DetectionPanel
        detections={detections}
        state={{ kind: 'success' }}
        onToggle={vi.fn()}
        onFocus={vi.fn()}
        onSelectAll={vi.fn()}
        onDeselectAll={vi.fn()}
        onSelectCategory={vi.fn()}
      />,
    )

    expect(screen.getByText('Detected PII')).toBeInTheDocument()
    expect(screen.getByText('alex@example.test')).toBeInTheDocument()
    expect(screen.getByText('Taylor')).toBeInTheDocument()
    expect(screen.getByText('Page 2')).toBeInTheDocument()
    expect(screen.getByText('90% confidence')).toBeInTheDocument()
    expect(screen.getByText('Regex')).toBeInTheDocument()
    expect(screen.getByText('1 selected / 2')).toBeInTheDocument()
  })

  it('routes individual and category selection actions', () => {
    const onToggle = vi.fn()
    const onSelectCategory = vi.fn()
    const onSelectAll = vi.fn()
    render(
      <DetectionPanel
        detections={detections}
        state={{ kind: 'success' }}
        onToggle={onToggle}
        onFocus={vi.fn()}
        onSelectAll={onSelectAll}
        onDeselectAll={vi.fn()}
        onSelectCategory={onSelectCategory}
      />,
    )

    fireEvent.click(screen.getByRole('checkbox', { name: /Select EMAIL detection/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all EMAIL detections' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))

    expect(onToggle).toHaveBeenCalledWith('email-1')
    expect(onSelectCategory).toHaveBeenCalledWith('EMAIL', true)
    expect(onSelectAll).toHaveBeenCalledOnce()
  })

  it('shows backend errors and non-fabricated empty states', () => {
    const { rerender } = render(
      <DetectionPanel
        detections={[]}
        state={{ kind: 'error', message: 'Detection endpoint unavailable' }}
        onToggle={vi.fn()}
        onFocus={vi.fn()}
        onSelectAll={vi.fn()}
        onDeselectAll={vi.fn()}
        onSelectCategory={vi.fn()}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Detection endpoint unavailable')

    rerender(
      <DetectionPanel
        detections={[]}
        state={{ kind: 'empty' }}
        onToggle={vi.fn()}
        onFocus={vi.fn()}
        onSelectAll={vi.fn()}
        onDeselectAll={vi.fn()}
        onSelectCategory={vi.fn()}
      />,
    )
    expect(screen.getByText('No PII was reported by the detection service.')).toBeInTheDocument()
  })

  it('shows page-specific partial-scan warnings alongside scanned-page findings', () => {
    render(
      <DetectionPanel
        detections={detections.slice(0, 1)}
        state={{
          kind: 'partial',
          message:
            'Page 2 could not be text-scanned. OCR is unavailable; image-only content was not scanned.',
        }}
        onToggle={vi.fn()}
        onFocus={vi.fn()}
        onSelectAll={vi.fn()}
        onDeselectAll={vi.fn()}
        onSelectCategory={vi.fn()}
      />,
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      'Page 2 could not be text-scanned',
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'image-only content was not scanned',
    )
    expect(screen.getByText('alex@example.test')).toBeInTheDocument()
  })
})
