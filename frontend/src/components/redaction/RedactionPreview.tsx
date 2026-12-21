import { useState } from 'react'
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react'
import type * as pdfjs from 'pdfjs-dist'
import type { PDFDetection } from '../../types/detection'
import type { PDFPage } from '../../types/pdf'
import { PDFViewer } from '../pdf/PDFViewer'

type RedactionPreviewProps = {
  pdfDocument: pdfjs.PDFDocumentProxy
  pages: PDFPage[]
  detections: PDFDetection[]
  selectedDetections: PDFDetection[]
  activePage: number
  zoom: number
  loading: boolean
  error?: string
  successMessage?: string
  onCancel: () => void
  onConfirm: () => void
  onPageChange: (pageNumber: number) => void
  onZoomChange: (zoom: number) => void
  onFocusDetection: (detection: PDFDetection) => void
}

export function RedactionPreview({
  pdfDocument,
  pages,
  detections,
  selectedDetections,
  activePage,
  zoom,
  loading,
  error,
  successMessage,
  onCancel,
  onConfirm,
  onPageChange,
  onZoomChange,
  onFocusDetection,
}: RedactionPreviewProps) {
  const [confirming, setConfirming] = useState(false)
  const selectedTypes = [...new Set(selectedDetections.map(({ type }) => type))]

  function confirmRedaction() {
    setConfirming(false)
    onConfirm()
  }

  return (
    <section className="redaction-preview" aria-labelledby="preview-title">
      <header className="preview-header">
        <button type="button" className="preview-back" onClick={onCancel}>
          <ArrowLeft size={16} /> Return to review
        </button>
        <div>
          <h1 id="preview-title">Redaction Preview</h1>
          <p>Review proposed redaction areas before applying changes.</p>
        </div>
        <button
          type="button"
          className="preview-confirm"
          disabled={selectedDetections.length === 0 || loading}
          onClick={() => setConfirming(true)}
        >
          {loading ? 'Applying…' : 'Confirm and redact'}
        </button>
      </header>
      <div className="preview-summary">
        <span><b>{selectedDetections.length}</b> selected findings</span>
        <span>Categories: {selectedTypes.length ? selectedTypes.join(', ') : 'None selected'}</span>
        <span className="preview-legend">
          <i className="legend-selected" /> Selected
          <i className="legend-unselected" /> Not selected
        </span>
      </div>
      <p className="preview-disclaimer">
        Review non-text content separately. Metadata, attachments, images, and
        scanned pages may contain information outside text redaction.
      </p>
      <div className="preview-page-controls">
        <button type="button" onClick={() => onPageChange(Math.max(1, activePage - 1))} disabled={activePage <= 1}>Previous page</button>
        <span>Page {activePage} of {pages.length}</span>
        <button type="button" onClick={() => onPageChange(Math.min(pages.length, activePage + 1))} disabled={activePage >= pages.length}>Next page</button>
        <button type="button" onClick={() => onZoomChange(Math.max(0.75, zoom - 0.25))} disabled={zoom <= 0.75}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => onZoomChange(Math.min(2.5, zoom + 0.25))} disabled={zoom >= 2.5}>+</button>
      </div>
      {error && <div className="redaction-notice redaction-notice--error" role="alert"><ShieldAlert size={16} />{error}</div>}
      {successMessage && <div className="redaction-notice" role="status"><ShieldCheck size={16} />{successMessage}</div>}
      <PDFViewer
        pdfDocument={pdfDocument}
        pages={pages}
        activePage={activePage}
        zoom={zoom}
        detections={detections}
        onFocusDetection={(detection) => {
          onPageChange(detection.pageNumber)
          onFocusDetection(detection)
        }}
      />
      {confirming && (
        <div className="confirm-backdrop">
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <ShieldAlert size={22} />
            <h2 id="confirm-title">Confirm permanent redaction</h2>
            <p>
              The selected areas will be sent to the configured PrivyShield
              backend and processed into a new PDF. The original remains unchanged.
            </p>
            <div className="confirm-dialog__actions">
              <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
              <button
                type="button"
                onClick={confirmRedaction}
                disabled={loading}
              >
                Redact {selectedDetections.length} findings
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
