import { useCallback, useState } from 'react'
import type * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentInfo, PDFLoadingState } from '../types/pdf'
import { validatePDFFile } from '../utils/pdfValidation'
import { inspectPDFOnBackend, loadPDFDocument } from '../services/pdfService'

export function usePDFDocument() {
  const [documentInfo, setDocumentInfo] = useState<PDFDocumentInfo | null>(null)
  const [originalFile, setOriginalFile] = useState<File | null>(null)
  const [pdfDocument, setPdfDocument] = useState<pdfjs.PDFDocumentProxy | null>(null)
  const [loadingState, setLoadingState] = useState<PDFLoadingState>({ kind: 'idle' })
  const [backendStatus, setBackendStatus] = useState<
    'unknown' | 'available' | 'unavailable'
  >('unknown')

  const openFile = useCallback(async (file: File) => {
    const validationError = validatePDFFile(file)
    if (validationError) {
      setLoadingState({ kind: 'error', message: validationError })
      return
    }

    setLoadingState({ kind: 'loading', progress: 10 })
    try {
      const result = await loadPDFDocument(file)
      setLoadingState({ kind: 'loading', progress: 85 })
      setDocumentInfo(result.documentInfo)
      setOriginalFile(file)
      setPdfDocument(result.pdfDocument)
      setLoadingState({ kind: 'ready' })

      void inspectPDFOnBackend(file).then((available) =>
        setBackendStatus(available ? 'available' : 'unavailable'),
      )
    } catch (error) {
      setDocumentInfo(null)
      setOriginalFile(null)
      setPdfDocument(null)
      setLoadingState({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to open this PDF.',
      })
    }
  }, [])

  const reset = useCallback(() => {
    setDocumentInfo(null)
    setOriginalFile(null)
    setPdfDocument(null)
    setLoadingState({ kind: 'idle' })
    setBackendStatus('unknown')
  }, [])

  return {
    documentInfo,
    originalFile,
    pdfDocument,
    loadingState,
    backendStatus,
    openFile,
    reset,
  }
}
