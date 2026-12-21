import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  ScanSearch,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { PDFDocumentInfo } from '../../types/pdf'

type PDFToolbarProps = {
  documentInfo: PDFDocumentInfo
  activePage: number
  zoom: number
  onPrevious: () => void
  onNext: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onReset: () => void
}

export function PDFToolbar({
  documentInfo,
  activePage,
  zoom,
  onPrevious,
  onNext,
  onZoomIn,
  onZoomOut,
  onReset,
}: PDFToolbarProps) {
  return (
    <header className="document-toolbar">
      <div className="document-toolbar__identity">
        <strong>{documentInfo.fileName}</strong>
        <span>{documentInfo.pageCount} pages · 0 PII findings</span>
      </div>
      <div className="document-toolbar__controls">
        <button type="button" onClick={onPrevious} disabled={activePage === 1} aria-label="Previous page">
          <ChevronLeft size={17} />
        </button>
        <span className="page-counter">{activePage} / {documentInfo.pageCount}</span>
        <button type="button" onClick={onNext} disabled={activePage === documentInfo.pageCount} aria-label="Next page">
          <ChevronRight size={17} />
        </button>
        <span className="toolbar-divider" />
        <button type="button" onClick={onZoomOut} disabled={zoom <= 0.75} aria-label="Zoom out">
          <ZoomOut size={17} />
        </button>
        <span className="zoom-counter">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={onZoomIn} disabled={zoom >= 2.5} aria-label="Zoom in">
          <ZoomIn size={17} />
        </button>
        <span className="toolbar-divider" />
        <button type="button" className="toolbar-action" disabled aria-label="Rescan PDF">
          <ScanSearch size={16} /> Rescan
        </button>
        <button type="button" className="toolbar-action" disabled aria-label="Apply redaction">
          <RotateCcw size={16} /> Apply Redaction
        </button>
        <button type="button" className="toolbar-action" disabled aria-label="Export PDF">
          <Download size={16} /> Export PDF
        </button>
        <button type="button" className="remove-button" onClick={onReset}>
          Remove
        </button>
      </div>
    </header>
  )
}
