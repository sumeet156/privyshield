import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PDFDocumentInfo } from '../../types/pdf'
import { PDFToolbar } from './PDFToolbar'

const documentInfo: PDFDocumentInfo = {
  fileName: 'contract.pdf',
  fileSize: 1024 * 512,
  pageCount: 3,
  encrypted: false,
  pages: [],
}

describe('PDFToolbar', () => {
  it('shows document status, gates export and routes navigation actions', () => {
    const onPrevious = vi.fn()
    const onPreview = vi.fn()
    const onExport = vi.fn()
    const props = {
      documentInfo,
      activePage: 2,
      zoom: 1.25,
      detectionCount: 4,
      selectedCount: 2,
      scanning: false,
      canExport: false,
      onPrevious,
      onNext: vi.fn(),
      onZoomIn: vi.fn(),
      onZoomOut: vi.fn(),
      onReset: vi.fn(),
      onRescan: vi.fn(),
      onPreview,
      onExport,
      onUploadAnother: vi.fn(),
    }

    const { rerender } = render(<PDFToolbar {...props} />)
    expect(screen.getByText('contract.pdf')).toBeInTheDocument()
    expect(screen.getByText(/4 findings/)).toBeInTheDocument()
    expect(screen.getByText('125%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export redacted PDF' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply Redaction' }))
    expect(onPrevious).toHaveBeenCalledOnce()
    expect(onPreview).toHaveBeenCalledOnce()
    expect(onExport).not.toHaveBeenCalled()

    rerender(<PDFToolbar {...props} canExport />)
    expect(screen.getByRole('button', { name: 'Export redacted PDF' })).toBeEnabled()
  })
})
