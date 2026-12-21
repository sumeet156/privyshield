import { useEffect, useState } from 'react'
import {
  FileText,
  FolderSearch,
  History,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { usePDFDocument } from './hooks/usePDFDocument'
import { PDFUploader } from './components/pdf/PDFUploader'
import { PDFToolbar } from './components/pdf/PDFToolbar'
import { PDFViewer } from './components/pdf/PDFViewer'

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand__icon"><ShieldCheck size={20} /></div>
        <div><strong>PrivyShield</strong><span>Local PDF protection</span></div>
      </div>
      <nav className="sidebar__nav" aria-label="Workspace sections">
        <button type="button" className="sidebar__item sidebar__item--active">
          <FileText size={17} /> Document
        </button>
        <button type="button" className="sidebar__item" disabled>
          <FolderSearch size={17} /> Redaction Preview
        </button>
        <button type="button" className="sidebar__item" disabled>
          <SlidersHorizontal size={17} /> Detection Rules
        </button>
        <button type="button" className="sidebar__item" disabled>
          <History size={17} /> Audit Trail
        </button>
      </nav>
      <div className="scan-summary">
        <span>Scan summary</span>
        <dl>
          <div><dt>Total findings</dt><dd>0</dd></div>
          <div><dt>Categories</dt><dd>0</dd></div>
          <div><dt>Redacted</dt><dd>0</dd></div>
          <div><dt>Risk level</dt><dd><b>—</b></dd></div>
        </dl>
      </div>
    </aside>
  )
}

function DetectionPanel() {
  return (
    <aside className="detection-panel" aria-label="Detected PII">
      <div className="detection-panel__header">
        <div>
          <span>PII review</span>
          <h2>Detected PII</h2>
        </div>
        <b>0</b>
      </div>
      <div className="detection-empty">
        <ShieldCheck size={22} />
        <strong>No findings yet</strong>
        <p>Upload a PDF to begin text extraction. Detection will be available in the next phase.</p>
      </div>
      <div className="privacy-note">
        <ShieldCheck size={14} />
        <span>Processing stays on this device.</span>
      </div>
    </aside>
  )
}

function App() {
  const {
    documentInfo,
    pdfDocument,
    loadingState,
    backendStatus,
    openFile,
    reset,
  } = usePDFDocument()
  const [activePage, setActivePage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [healthAvailable, setHealthAvailable] = useState<boolean | null>(null)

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
    setActivePage(1)
  }, [documentInfo])

  const error =
    loadingState.kind === 'error' ? loadingState.message : undefined
  const loading = loadingState.kind === 'loading'

  return (
    <main className="app-shell">
      <Sidebar />
      <section className="workspace">
        {documentInfo && pdfDocument ? (
          <>
            <PDFToolbar
              documentInfo={documentInfo}
              activePage={activePage}
              zoom={zoom}
              onPrevious={() => setActivePage((page) => Math.max(1, page - 1))}
              onNext={() =>
                setActivePage((page) =>
                  Math.min(documentInfo.pageCount, page + 1),
                )
              }
              onZoomIn={() => setZoom((value) => Math.min(2.5, value + 0.25))}
              onZoomOut={() => setZoom((value) => Math.max(0.75, value - 0.25))}
              onReset={reset}
            />
            <div className="workspace-status">
              <span className={healthAvailable ? 'status-dot status-dot--ok' : 'status-dot'} />
              <span>
                {healthAvailable === null
                  ? 'Checking local service'
                  : healthAvailable
                    ? 'Local processing available'
                    : 'Running with local browser PDF processing'}
              </span>
              {backendStatus === 'unavailable' && (
                <span className="backend-note">Backend PDF validation unavailable</span>
              )}
            </div>
            <PDFViewer
              pdfDocument={pdfDocument}
              pages={documentInfo.pages}
              activePage={activePage}
              zoom={zoom}
            />
          </>
        ) : (
          <div className="upload-workspace">
            <div className="workspace-heading">
              <div>
                <span>Document workspace</span>
                <h1>Secure PDF Review</h1>
              </div>
              <span className={healthAvailable ? 'local-chip local-chip--ok' : 'local-chip'}>
                {healthAvailable ? 'Local backend connected' : 'Browser processing'}
              </span>
            </div>
            {loadingState.kind === 'loading' && (
              <div className="processing-banner" role="status">
                Reading PDF and extracting page text…
              </div>
            )}
            <PDFUploader
              onFileSelected={(file) => void openFile(file)}
              loading={loading}
              error={error}
            />
          </div>
        )}
      </section>
      <DetectionPanel />
    </main>
  )
}

export default App
