import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PDFUploader } from './PDFUploader'

describe('PDFUploader', () => {
  it('passes a selected PDF file to the document workflow', () => {
    const onFileSelected = vi.fn()
    render(<PDFUploader onFileSelected={onFileSelected} loading={false} />)
    const file = new File(['pdf'], 'sample.pdf', { type: 'application/pdf' })
    const input = screen
      .getByRole('region', { name: 'PDF upload area' })
      .querySelector('input')!
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: { 0: file, length: 1, item: (index: number) => index === 0 ? file : null },
    })

    fireEvent.change(input)

    expect(onFileSelected).toHaveBeenCalledWith(file)
  })

  it('disables selection while a document is loading', () => {
    render(<PDFUploader onFileSelected={vi.fn()} loading />)

    expect(screen.getByRole('button', { name: 'Choose PDF' })).toBeDisabled()
  })
})
