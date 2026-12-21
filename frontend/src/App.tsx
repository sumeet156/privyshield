import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { DetectionPanel } from './components/detection/DetectionPanel'
import { Sidebar } from './components/layout/Sidebar'
import { AuditView, RulesView } from './components/layout/WorkspaceInfo'
import { PDFUploader } from './components/pdf/PDFUploader'
import { PDFToolbar } from './components/pdf/PDFToolbar'
import { PDFViewer } from './components/pdf/PDFViewer'
import { RedactionPreview } from './components/redaction/RedactionPreview'
import { usePDFDetection } from './hooks/usePDFDetection'
import { usePDFDocument } from './hooks/usePDFDocument'
import { usePDFRedaction } from './hooks/usePDFRedaction'
import type { PDFDetection } from './types/detection'
import type { WorkspaceView, AuditEntry } from './types/workspace'

function App() {
  const {
    documentInfo,
    originalFile,
    pdfDocument,
    loadingState,
    backendStatus,
    openFile,
    reset: resetDocument,
  } = usePDFDocument()
  const {
    detections,
    selectedIds,
    selectedDetections,
    state: detectionState,
    runDetection,
    toggleDetection,
    selectAll,
    deselectAll,
    selectCategory,
    clear: clearDetections,
  } = usePDFDetection()
  const {
    state: redactionState,
    applyRedaction,
    exportRedactedPDF,
    reset: resetRedaction,
  } = usePDFRedaction()

  const [view, setView] = useState<WorkspaceView>('document')
  const [activePage, setActivePage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [focusedId, setFocusedId] = useState<string>()
  const [healthAvailable, setHealthAvailable] = useState<boolean | null>(null)
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([])
  const auditId = useRef(0)
  const replacementInputRef = useRef<HTMLInputElement>(null)
  const scanningRef = useRef(false)
  const previousRedactionState = useRef(redactionState)

  function recordActivity(description: string) {
    const time = new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date())
    setAuditEntries((entries) =>
      [{ id: ++auditId.current, description, time }, ...entries].slice(0, 30),
    )
  }

  useEffect(() => {
    const apiBaseUrl = (
      import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'
    ).replace(/\/+$/, '')
    void fetch(`${apiBaseUrl}/api/v1/health`, {
      signal: AbortSignal.timeout(3000),
    })
      .then((response) => setHealthAvailable(response.ok))
      .catch(() => setHealthAvailable(false))
  }, [])

  useEffect(() => {
    if (!originalFile) return
    setView('document')
    setFocusedId(undefined)
    resetRedaction()
    recordActivity('Opened a PDF document')
    scanningRef.current = true
    void runDetection(originalFile, documentInfo?.pageCount)
  }, [documentInfo?.pageCount, originalFile, resetRedaction, runDetection])

  useEffect(() => {
    if (!scanningRef.current || !['success', 'empty', 'no_text', 'partial', 'error'].includes(detectionState.kind)) return
    scanningRef.current = false
    if (detectionState.kind === 'success' || detectionState.kind === 'empty') {
      recordActivity(`Detection completed: ${detections.length} finding(s)`)
    } else if (detectionState.kind === 'no_text') {
      recordActivity('No extractable text was available for detection')
    } else if (detectionState.kind === 'partial') {
      recordActivity(
        `Partial detection completed: ${detections.length} finding(s); some pages or detection features were unavailable`,
      )
    } else {
      recordActivity('Detection could not be completed')
    }
  }, [detectionState, detections.length])

  useEffect(() => {
    if (redactionState !== previousRedactionState.current) {
      previousRedactionState.current = redactionState
      if (redactionState.kind === 'success') {
        recordActivity(
          `Redacted ${redactionState.redactedCount} finding(s); downloaded the redacted PDF`,
        )
      }
    }
  }, [redactionState])

  useEffect(() => {
    setActivePage(1)
  }, [documentInfo])

  const categoryCount = new Set(detections.map(({ type }) => type)).size
  const redactedCount =
    redactionState.kind === 'success' ? redactionState.redactedCount : 0
  const riskLevel =
    (detectionState.kind === 'success' || detectionState.kind === 'partial') &&
    detections.length > 0
      ? 'Review'
      : detectionState.kind === 'empty'
        ? 'No findings'
        : detectionState.kind === 'no_text'
          ? 'No text'
        : '—'
  const noExtractableText =
    documentInfo !== null &&
    documentInfo.pages.every((page) => page.text.trim().length === 0)
  const loading = loadingState.kind === 'loading'
  const isScanning = detectionState.kind === 'loading'
  const redactionError =
    redactionState.kind === 'error' ? redactionState.message : undefined
  const redactionSuccess =
    redactionState.kind === 'success'
      ? `${redactionState.redactedCount} finding(s) redacted. Downloaded ${redactionState.filename}.`
      : undefined

  function resetWorkspace() {
    resetDocument()
    clearDetections()
    resetRedaction()
    setFocusedId(undefined)
    setActivePage(1)
    setZoom(1)
    setView('document')
    recordActivity('Cleared the open document and detection results')
  }

  function focusDetection(detection: PDFDetection) {
    setFocusedId(detection.id)
    setActivePage(detection.pageNumber)
    setView('document')
  }

  const renderDocument = Boolean(documentInfo && pdfDocument)

  return (
    <main className="app-shell">
      <Sidebar
        view={view}
        onNavigate={(nextView) => {
          if (nextView === 'preview' && !documentInfo) return
          setView(nextView)
        }}
        detectionCount={detections.length}
        categoryCount={categoryCount}
        redactedCount={redactedCount}
        riskLevel={riskLevel}
      />
      <section className="workspace">
        {renderDocument && documentInfo && pdfDocument ? (
          <>
            <PDFToolbar
              documentInfo={documentInfo}
              activePage={activePage}
              zoom={zoom}
              detectionCount={detections.length}
              selectedCount={selectedIds.size}
              scanning={isScanning}
              canExport={redactionState.kind === 'success'}
              onPrevious={() => setActivePage((page) => Math.max(1, page - 1))}
              onNext={() =>
                setActivePage((page) => Math.min(documentInfo.pageCount, page + 1))
              }
              onZoomIn={() => setZoom((value) => Math.min(2.5, value + 0.25))}
              onZoomOut={() => setZoom((value) => Math.max(0.75, value - 0.25))}
              onReset={resetWorkspace}
              onRescan={() => {
                if (!originalFile) return
                scanningRef.current = true
                void runDetection(originalFile, documentInfo.pageCount)
              }}
              onPreview={() => setView('preview')}
              onExport={exportRedactedPDF}
              onUploadAnother={() => replacementInputRef.current?.click()}
            />
            <div className="workspace-status">
              <span className={healthAvailable ? 'status-dot status-dot--ok' : 'status-dot'} />
              <span>
                {healthAvailable === null
                  ? 'Checking configured backend'
                  : healthAvailable
                    ? 'Configured backend available'
                    : 'Configured backend unavailable'}
              </span>
              {backendStatus === 'unavailable' && (
                <span className="backend-note">PDF inspection backend unavailable</span>
              )}
              {loadingState.kind === 'error' && (
                <span className="backend-note" role="alert">{loadingState.message}</span>
              )}
            </div>
            {noExtractableText && (
              <div className="ocr-warning" role="status">
                This PDF appears to contain scanned or image-based pages. Text-based detection is not available for these pages. OCR support is not currently enabled.
              </div>
            )}
            {view === 'document' && (
              <PDFViewer
                pdfDocument={pdfDocument}
                pages={documentInfo.pages}
                activePage={activePage}
                zoom={zoom}
                detections={detections}
                focusedId={focusedId}
                onFocusDetection={focusDetection}
              />
            )}
            {view === 'preview' && originalFile && (
              <RedactionPreview
                pdfDocument={pdfDocument}
                pages={documentInfo.pages}
                detections={detections}
                selectedDetections={selectedDetections}
                activePage={activePage}
                zoom={zoom}
                loading={redactionState.kind === 'loading'}
                error={redactionError}
                successMessage={redactionSuccess}
                onCancel={() => setView('document')}
                onPageChange={setActivePage}
                onZoomChange={setZoom}
                onConfirm={() => void applyRedaction(originalFile, selectedDetections)}
                onFocusDetection={(detection) => {
                  setFocusedId(detection.id)
                  setActivePage(detection.pageNumber)
                }}
              />
            )}
            {view === 'rules' && (
              <RulesView state={detectionState} detections={detections} />
            )}
            {view === 'audit' && <AuditView entries={auditEntries} />}
          </>
        ) : (
          <div className="upload-workspace">
            <div className="workspace-heading">
              <div>
                <span>Document workspace</span>
                <h1>Secure PDF Review</h1>
              </div>
              <span className={healthAvailable ? 'local-chip local-chip--ok' : 'local-chip'}>
                {healthAvailable === null
                  ? 'Checking backend'
                  : healthAvailable
                    ? 'Configured backend connected'
                    : 'Backend unavailable'}
              </span>
            </div>
            {loading && (
              <div className="processing-banner" role="status">
                Reading PDF and extracting page text…
              </div>
            )}
            <PDFUploader
              onFileSelected={(file) => void openFile(file)}
              loading={loading}
              error={loadingState.kind === 'error' ? loadingState.message : undefined}
            />
            <div className="upload-privacy">
              <ShieldCheck size={16} />
              <p>
                PDFs are processed in this browser and sent only to the API
                endpoint configured for this application. The default endpoint
                is local. Files are not saved to browser storage.
              </p>
            </div>
          </div>
        )}
      </section>
      <DetectionPanel
        detections={renderDocument ? detections : []}
        state={renderDocument ? detectionState : { kind: 'idle' }}
        focusedId={focusedId}
        onToggle={toggleDetection}
        onFocus={focusDetection}
        onSelectAll={selectAll}
        onDeselectAll={deselectAll}
        onSelectCategory={selectCategory}
        onRescan={
          originalFile
            ? () => {
                scanningRef.current = true
                void runDetection(originalFile, documentInfo?.pageCount)
              }
            : undefined
        }
      />
      <input
        ref={replacementInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.item(0)
          event.target.value = ''
          if (file) void openFile(file)
        }}
      />
    </main>
  )
}

export default App
