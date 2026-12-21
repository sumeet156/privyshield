import { useEffect, useRef, useState } from 'react'
import type * as pdfjs from 'pdfjs-dist'
import type { PDFPage as PDFPageInfo } from '../../types/pdf'

type PDFPageProps = {
  pdfDocument: pdfjs.PDFDocumentProxy
  page: PDFPageInfo
  zoom: number
}

export function PDFPage({ pdfDocument, page, zoom }: PDFPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [renderError, setRenderError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function renderPage() {
      try {
        setRenderError('')
        const pdfPage = await pdfDocument.getPage(page.pageNumber)
        const viewport = pdfPage.getViewport({ scale: zoom })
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
        await pdfPage.render({
          canvas,
          canvasContext: context,
          viewport,
          transform,
        }).promise
      } catch (error) {
        if (!cancelled) {
          setRenderError(
            error instanceof Error ? error.message : 'Unable to render this page.',
          )
        }
      }
    }

    void renderPage()
    return () => {
      cancelled = true
    }
  }, [pdfDocument, page.pageNumber, zoom])

  return (
    <article className="pdf-page-sheet" aria-label={`PDF page ${page.pageNumber}`}>
      {renderError ? (
        <div className="pdf-page-error" role="alert">{renderError}</div>
      ) : (
        <canvas ref={canvasRef} />
      )}
      <span className="pdf-page-label">Page {page.pageNumber}</span>
    </article>
  )
}
