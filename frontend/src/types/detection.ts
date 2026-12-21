export type DetectionSource = 'REGEX' | 'NLP' | 'CUSTOM'

export type PDFRect = {
  x0: number
  y0: number
  x1: number
  y1: number
}

export type PDFDetection = {
  id: string
  type: string
  value: string
  pageNumber: number
  bboxes: PDFRect[]
  confidence?: number
  source: DetectionSource
  selected: boolean
}

export type DetectionResponse = {
  processing_status: 'success' | 'partial' | 'no_text'
  page_count: number
  detections: PDFDetection[]
  category_counts: Record<string, number>
  warnings: string[]
}

export type DetectionState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'success' }
  | { kind: 'empty' }
  | { kind: 'no_text'; message?: string }
  | { kind: 'partial'; message?: string }
  | { kind: 'error'; message: string }
