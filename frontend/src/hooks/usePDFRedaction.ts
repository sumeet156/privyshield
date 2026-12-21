import { useCallback, useState } from 'react'
import type { PDFDetection } from '../types/detection'
import { downloadPDF, getRedactedFilename, redactPDF } from '../services/redactionService'

export type RedactionState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'success'; redactedCount: number; filename: string }
  | { kind: 'error'; message: string }

export function usePDFRedaction() {
  const [state, setState] = useState<RedactionState>({ kind: 'idle' })
  const [redactedBlob, setRedactedBlob] = useState<Blob | null>(null)

  const applyRedaction = useCallback(
    async (file: File, detections: PDFDetection[]) => {
      if (detections.length === 0) {
        setState({ kind: 'error', message: 'Select at least one finding to redact.' })
        return false
      }

      setState({ kind: 'loading' })
      try {
        const { blob, redactedCount } = await redactPDF(file, detections)
        const filename = getRedactedFilename(file.name)
        setRedactedBlob(blob)
        downloadPDF(blob, filename)
        setState({ kind: 'success', redactedCount, filename })
        return true
      } catch (error) {
        setState({
          kind: 'error',
          message:
            error instanceof Error ? error.message : 'PDF redaction failed.',
        })
        return false
      }
    },
    [],
  )

  const reset = useCallback(() => {
    setState({ kind: 'idle' })
    setRedactedBlob(null)
  }, [])

  const exportRedactedPDF = useCallback(() => {
    if (redactedBlob && state.kind === 'success') {
      downloadPDF(redactedBlob, state.filename)
    }
  }, [redactedBlob, state])

  return { state, redactedBlob, applyRedaction, exportRedactedPDF, reset }
}
