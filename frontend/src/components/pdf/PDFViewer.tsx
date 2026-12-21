import type * as pdfjs from 'pdfjs-dist'
import type { PDFDetection } from '../../types/detection'
import type { PDFPage as PDFPageInfo } from '../../types/pdf'
import { PDFPage } from './PDFPage'

type PDFViewerProps = {
  pdfDocument: pdfjs.PDFDocumentProxy
  pages: PDFPageInfo[]
  activePage: number
  zoom: number
  detections: PDFDetection[]
  focusedId?: string
  onFocusDetection?: (detection: PDFDetection) => void
}

export function PDFViewer({
  pdfDocument,
  pages,
  activePage,
  zoom,
  detections,
  focusedId,
  onFocusDetection,
}: PDFViewerProps) {
  const page = pages.find((item) => item.pageNumber === activePage)
  if (!page) return null

  return (
    <div className="pdf-viewer" role="region" aria-label="PDF document viewer">
      <PDFPage
        pdfDocument={pdfDocument}
        page={page}
        zoom={zoom}
        detections={detections}
        focusedId={focusedId}
        onFocusDetection={onFocusDetection ?? (() => undefined)}
      />
    </div>
  )
}
