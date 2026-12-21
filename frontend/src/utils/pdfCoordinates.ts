import type { PDFRect } from '../types/detection'

export type ViewportLike = {
  convertToViewportPoint: (x: number, y: number) => number[]
  width: number
  height: number
}

export type ViewportRect = {
  left: number
  top: number
  width: number
  height: number
}

export function toViewportRect(
  bbox: PDFRect,
  pageHeight: number,
  viewport: ViewportLike,
  viewBox: [number, number, number, number] = [0, 0, viewport.width, pageHeight],
): ViewportRect {
  const [minX, , , maxY] = viewBox
  const topLeft = viewport.convertToViewportPoint(
    minX + bbox.x0,
    maxY - bbox.y0,
  )
  const bottomRight = viewport.convertToViewportPoint(
    minX + bbox.x1,
    maxY - bbox.y1,
  )
  const [x0, y0] = topLeft
  const [x1, y1] = bottomRight

  return {
    left: Math.min(x0, x1),
    top: Math.min(y0, y1),
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0),
  }
}
