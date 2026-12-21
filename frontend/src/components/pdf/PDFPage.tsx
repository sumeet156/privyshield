import { useEffect, useRef, useState } from 'react'
import type * as pdfjs from 'pdfjs-dist'
import type { PDFDetection } from '../../types/detection'
import type { PDFPage as PDFPageInfo } from '../../types/pdf'
import { PDFHighlightLayer } from './PDFHighlightLayer'

type PDFPageProps = {
  pdfDocument: pdfjs.PDFDocumentProxy
  page: PDFPageInfo
  zoom: number
  detections: PDFDetection[]
  focusedId?: string
  onFocusDetection: (detection: PDFDetection) => void
}

export function PDFPage({
  pdfDocument,
  page,
  zoom,
  detections,
  focusedId,
  onFocusDetection,
}: PDFPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [renderError, setRenderError] = useState('')
  const [viewport, setViewport] = useState<pdfjs.PageViewport | null>(null)
  const [rendering, setRendering] = useState(true)

  useEffect(() => {
    let cancelled = false
    let renderTask: pdfjs.RenderTask | undefined

    async function renderPage() {
      try {
        setRenderError('')
        setRendering(true)
        const pdfPage = await pdfDocument.getPage(page.pageNumber)
        const viewport = pdfPage.getViewport({ scale: zoom })
        if (cancelled) return
        setViewport(viewport)
        const canvas = canvasRef.current
        if (!canvas || cancelled) return

        const context = canvas.getContext('2d')
        if (!context) throw new Error('Canvas rendering is unavailable.')

        const pixelRatio = window.devicePixelRatio || 1
        canvas.width = Math.floor(viewport.width * pixelRatio)
        canvas.height = Math.floor(viewport.height * pixelRatio)
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`

        const transform =
          pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0]
        renderTask = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport,
          transform,
        })
        await renderTask.promise
        if (!cancelled) setRendering(false)
      } catch (error) {
        if (!cancelled && !(error instanceof Error && error.name === 'RenderingCancelledException')) {
          setRendering(false)
          setRenderError(
            error instanceof Error ? error.message : 'Unable to render this page.',
          )
        }
      }
    }

    void renderPage()
    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [pdfDocument, page.pageNumber, zoom])

  return (
    <article className="pdf-page-sheet" aria-label={`PDF page ${page.pageNumber}`}>
      {renderError ? (
        <div className="pdf-page-error" role="alert">{renderError}</div>
      ) : (
        <div className="pdf-canvas-wrap">
          <canvas ref={canvasRef} />
          {rendering && <span className="pdf-rendering" role="status">Rendering page…</span>}
          {viewport && (
            <PDFHighlightLayer
              detections={detections}
              pageNumber={page.pageNumber}
              pageHeight={page.height}
              viewBox={page.viewBox}
              viewport={viewport}
              focusedId={focusedId}
              onFocus={onFocusDetection}
            />
          )}
        </div>
      )}
      <span className="pdf-page-label">Page {page.pageNumber}</span>
    </article>
  )
}
