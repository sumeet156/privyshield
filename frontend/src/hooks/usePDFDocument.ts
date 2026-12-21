import { useCallback, useRef, useState } from 'react'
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
  const pdfDocumentRef = useRef<pdfjs.PDFDocumentProxy | null>(null)
  const requestId = useRef(0)

  const openFile = useCallback(async (file: File) => {
    const currentRequestId = ++requestId.current
    const validationError = validatePDFFile(file)
    if (validationError) {
      setLoadingState({ kind: 'error', message: validationError })
      return
    }

    setLoadingState({ kind: 'loading', progress: 10 })
    try {
      const result = await loadPDFDocument(file)
      if (currentRequestId !== requestId.current) {
        await result.pdfDocument.loadingTask.destroy()
        return
      }
      const previousDocument = pdfDocumentRef.current
      pdfDocumentRef.current = result.pdfDocument
      setLoadingState({ kind: 'loading', progress: 85 })
      setDocumentInfo(result.documentInfo)
      setOriginalFile(file)
      setPdfDocument(result.pdfDocument)
      setLoadingState({ kind: 'ready' })
      if (previousDocument && previousDocument !== result.pdfDocument) {
        void previousDocument.loadingTask.destroy()
      }

      void inspectPDFOnBackend(file).then((available) =>
        currentRequestId === requestId.current &&
          setBackendStatus(available ? 'available' : 'unavailable'),
      )
    } catch (error) {
      if (currentRequestId !== requestId.current) return
      const previousDocument = pdfDocumentRef.current
      pdfDocumentRef.current = null
      if (previousDocument) void previousDocument.loadingTask.destroy()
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
    requestId.current += 1
    const previousDocument = pdfDocumentRef.current
    pdfDocumentRef.current = null
    if (previousDocument) void previousDocument.loadingTask.destroy()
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
