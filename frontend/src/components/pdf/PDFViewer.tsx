import type * as pdfjs from 'pdfjs-dist'
import type { PDFPage as PDFPageInfo } from '../../types/pdf'
import { PDFPage } from './PDFPage'

type PDFViewerProps = {
  pdfDocument: pdfjs.PDFDocumentProxy
  pages: PDFPageInfo[]
  activePage: number
  zoom: number
}

export function PDFViewer({
  pdfDocument,
  pages,
  activePage,
  zoom,
}: PDFViewerProps) {
  const page = pages.find((item) => item.pageNumber === activePage)
  if (!page) return null

  return (
    <div className="pdf-viewer" role="region" aria-label="PDF document viewer">
      <PDFPage pdfDocument={pdfDocument} page={page} zoom={zoom} />
    </div>
  )
}
