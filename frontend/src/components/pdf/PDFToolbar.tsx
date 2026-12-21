import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  ScanSearch,
  ZoomIn,
  ZoomOut,
  Upload,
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
  detectionCount: number
  selectedCount: number
  scanning: boolean
  canExport: boolean
  onRescan: () => void
  onPreview: () => void
  onExport: () => void
  onUploadAnother: () => void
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
  detectionCount,
  selectedCount,
  scanning,
  canExport,
  onRescan,
  onPreview,
  onExport,
  onUploadAnother,
}: PDFToolbarProps) {
  return (
    <header className="document-toolbar">
      <div className="document-toolbar__identity">
        <strong>{documentInfo.fileName}</strong>
        <span>{documentInfo.pageCount} pages · {formatFileSize(documentInfo.fileSize)} · {detectionCount} findings</span>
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
        <button type="button" className="toolbar-action" onClick={onRescan} disabled={scanning} aria-label="Rescan PDF">
          <ScanSearch size={16} /> {scanning ? 'Scanning…' : 'Rescan'}
        </button>
        <button type="button" className="toolbar-action" onClick={onPreview} disabled={selectedCount === 0} aria-label="Apply Redaction">
          <RotateCcw size={16} /> Apply Redaction ({selectedCount})
        </button>
        <button type="button" className="toolbar-action" onClick={onExport} disabled={!canExport} aria-label="Export redacted PDF">
          <Download size={16} /> Export PDF
        </button>
        <button type="button" className="remove-button" onClick={onReset}>
          Remove
        </button>
        <button type="button" className="toolbar-action" onClick={onUploadAnother} aria-label="Upload another PDF">
          <Upload size={15} /> Upload another
        </button>
      </div>
    </header>
  )
}

function formatFileSize(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`
}
