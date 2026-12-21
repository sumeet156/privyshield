export type PDFPage = {
  pageNumber: number
  width: number
  height: number
  rotation: number
  viewBox: [number, number, number, number]
  text: string
}

export type PDFDocumentInfo = {
  fileName: string
  fileSize: number
  pageCount: number
  pages: PDFPage[]
  encrypted: boolean
}

export type PDFLoadingState =
  | { kind: 'idle' }
  | { kind: 'loading'; progress: number }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
