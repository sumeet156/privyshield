import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../../types/detection'
import type { PDFPage } from '../../types/pdf'
import { RedactionPreview } from './RedactionPreview'

vi.mock('../pdf/PDFViewer', () => ({
  PDFViewer: () => <div data-testid="preview-pdf" />,
}))

const page: PDFPage = {
  pageNumber: 1,
  width: 612,
  height: 792,
  rotation: 0,
  viewBox: [0, 0, 612, 792],
  text: 'fixture',
}
const detection: PDFDetection = {
  id: 'pii-1',
  type: 'EMAIL',
  value: 'alex@example.test',
  pageNumber: 1,
  bboxes: [{ x0: 12, y0: 20, x1: 80, y1: 32 }],
  source: 'REGEX',
  selected: true,
}

describe('RedactionPreview', () => {
  it('shows the selected count and requires explicit confirmation', () => {
    const onConfirm = vi.fn()
    render(
      <RedactionPreview
        pdfDocument={{} as import('pdfjs-dist').PDFDocumentProxy}
        pages={[page]}
        detections={[detection]}
        selectedDetections={[detection]}
        activePage={1}
        zoom={1}
        loading={false}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        onPageChange={vi.fn()}
        onZoomChange={vi.fn()}
        onFocusDetection={vi.fn()}
      />,
    )

    expect(screen.getByTestId('preview-pdf')).toBeInTheDocument()
    expect(screen.getByText(/selected findings/)).toHaveTextContent('1 selected findings')
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and redact' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Redact 1 findings' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('prevents confirmation when nothing is selected and can return to review', () => {
    const onCancel = vi.fn()
    render(
      <RedactionPreview
        pdfDocument={{} as import('pdfjs-dist').PDFDocumentProxy}
        pages={[page]}
        detections={[{ ...detection, selected: false }]}
        selectedDetections={[]}
        activePage={1}
        zoom={1}
        loading={false}
        onCancel={onCancel}
        onConfirm={vi.fn()}
        onPageChange={vi.fn()}
        onZoomChange={vi.fn()}
        onFocusDetection={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Confirm and redact' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Return to review' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
