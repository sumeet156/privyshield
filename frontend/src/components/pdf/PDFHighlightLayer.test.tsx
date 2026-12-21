import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../../types/detection'
import { PDFHighlightLayer } from './PDFHighlightLayer'

const detection: PDFDetection = {
  id: 'email-1',
  type: 'EMAIL',
  value: 'alex@example.test',
  pageNumber: 2,
  bboxes: [
    { x0: 10, y0: 20, x1: 50, y1: 35 },
    { x0: 60, y0: 20, x1: 100, y1: 35 },
  ],
  source: 'REGEX',
  selected: true,
}

describe('PDFHighlightLayer', () => {
  it('renders each backend bbox in the current viewport and focuses its detection', () => {
    const onFocus = vi.fn()
    const viewport = {
      width: 600,
      height: 800,
      convertToViewportPoint: (x: number, y: number) => [x * 2, (400 - y) * 2],
    }

    render(
      <PDFHighlightLayer
        detections={[detection]}
        pageNumber={2}
        pageHeight={400}
        viewBox={[0, 0, 300, 400]}
        viewport={viewport}
        focusedId="email-1"
        onFocus={onFocus}
      />,
    )

    const regions = screen.getAllByRole('button', { name: 'EMAIL detection on page 2' })
    expect(regions).toHaveLength(2)
    expect(regions[0]).toHaveAttribute('x', '20')
    expect(regions[0]).toHaveAttribute('y', '40')
    expect(regions[0]).toHaveAttribute('width', '80')
    fireEvent.click(regions[1])
    expect(onFocus).toHaveBeenCalledWith(detection)
  })
})
