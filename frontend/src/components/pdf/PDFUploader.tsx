import { useRef, useState } from 'react'
import { FileText, Upload } from 'lucide-react'

type PDFUploaderProps = {
  onFileSelected: (file: File) => void
  loading: boolean
  error?: string
}

export function PDFUploader({
  onFileSelected,
  loading,
  error,
}: PDFUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function acceptFiles(files: FileList | null) {
    const file = files?.item(0)
    if (file) onFileSelected(file)
  }

  return (
    <section
      className={`pdf-uploader${dragging ? ' pdf-uploader--dragging' : ''}`}
      onDragEnter={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        acceptFiles(event.dataTransfer.files)
      }}
      aria-label="PDF upload area"
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => acceptFiles(event.target.files)}
        hidden
      />
      <div className="pdf-uploader__icon" aria-hidden="true">
        <FileText size={32} />
      </div>
      <h2>Upload a PDF document</h2>
      <p>Drag and drop a PDF here, or select a file from your device.</p>
      <button
        type="button"
        className="primary-button"
        onClick={() => inputRef.current?.click()}
        disabled={loading}
      >
        <Upload size={16} />
        Choose PDF
      </button>
      <span className="upload-limit">PDF only · Maximum 10 MB · Up to 50 pages</span>
      {error && <p className="upload-error" role="alert">{error}</p>}
    </section>
  )
}
