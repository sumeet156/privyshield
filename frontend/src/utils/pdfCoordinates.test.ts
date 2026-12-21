import { describe, expect, it } from 'vitest'
import { toViewportRect, type ViewportLike } from './pdfCoordinates'

function viewport(
  transform: (x: number, y: number) => [number, number],
  width = 300,
  height = 400,
): ViewportLike {
  return {
    width,
    height,
    convertToViewportPoint: transform,
  }
}

describe('toViewportRect', () => {
  it('maps PyMuPDF top-origin coordinates at a scaled zero-degree viewport', () => {
    const scaledViewport = viewport((x, y) => [x * 2, (400 - y) * 2], 600, 800)

    expect(
      toViewportRect(
        { x0: 10, y0: 20, x1: 50, y1: 35 },
        400,
        scaledViewport,
        [0, 0, 300, 400],
      ),
    ).toEqual({ left: 20, top: 40, width: 80, height: 30 })
  })

  it('normalizes the swapped rectangle produced by a 90-degree rotated viewport', () => {
    const rotatedViewport = viewport((x, y) => [400 - y, x], 400, 300)

    expect(
      toViewportRect(
        { x0: 10, y0: 20, x1: 50, y1: 35 },
        400,
        rotatedViewport,
        [0, 0, 300, 400],
      ),
    ).toEqual({ left: 20, top: 10, width: 15, height: 40 })
  })

  it('accounts for a non-zero PDF page view-box origin', () => {
    const croppedViewport = viewport((x, y) => [x - 20, 500 - y], 300, 500)

    expect(
      toViewportRect(
        { x0: 10, y0: 20, x1: 30, y1: 40 },
        500,
        croppedViewport,
        [20, 10, 320, 510],
      ),
    ).toEqual({ left: 10, top: 10, width: 20, height: 20 })
  })
})
