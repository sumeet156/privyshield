import { useCallback, useMemo, useRef, useState } from 'react'
import { detectPDF } from '../services/detectionService'
import type { DetectionState, PDFDetection } from '../types/detection'

export function usePDFDetection() {
  const [detections, setDetections] = useState<PDFDetection[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [state, setState] = useState<DetectionState>({ kind: 'idle' })
  const requestId = useRef(0)

  const runDetection = useCallback(async (file: File, pageCount?: number) => {
    const currentRequestId = ++requestId.current
    setState({ kind: 'loading' })
    try {
      const response = await detectPDF(file)
      if (currentRequestId !== requestId.current) return
      if (
        pageCount !== undefined &&
        response.detections.some((detection) => detection.pageNumber > pageCount)
      ) {
        throw new Error('The detection service returned a page outside this PDF.')
      }
      setDetections(response.detections)
      setSelectedIds(new Set())
      if (response.processing_status === 'no_text') {
        setState({
          kind: 'no_text',
          message: response.warnings.join(' '),
        })
      } else if (
        response.processing_status === 'partial' ||
        response.warnings.length > 0
      ) {
        setState({
          kind: 'partial',
          message: response.warnings.join(' ') || 'Some detection features were unavailable.',
        })
      } else {
        setState(response.detections.length > 0 ? { kind: 'success' } : { kind: 'empty' })
      }
    } catch (error) {
      if (currentRequestId !== requestId.current) return
      setDetections([])
      setSelectedIds(new Set())
      setState({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'PDF detection failed.',
      })
    }
  }, [])

  const toggleDetection = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(detections.map(({ id }) => id)))
  }, [detections])

  const deselectAll = useCallback(() => setSelectedIds(new Set()), [])

  const selectCategory = useCallback(
    (type: string, selected: boolean) => {
      setSelectedIds((current) => {
        const next = new Set(current)
        detections
          .filter((detection) => detection.type === type)
          .forEach(({ id }) => {
            if (selected) next.add(id)
            else next.delete(id)
          })
        return next
      })
    },
    [detections],
  )

  const selectedDetections = useMemo(
    () =>
      detections
        .filter((detection) => selectedIds.has(detection.id))
        .map((detection) => ({ ...detection, selected: true })),
    [detections, selectedIds],
  )

  const displayDetections = useMemo(
    () =>
      detections.map((detection) => ({
        ...detection,
        selected: selectedIds.has(detection.id),
      })),
    [detections, selectedIds],
  )

  const clear = useCallback(() => {
    requestId.current += 1
    setDetections([])
    setSelectedIds(new Set())
    setState({ kind: 'idle' })
  }, [])

  return {
    detections: displayDetections,
    selectedIds,
    selectedDetections,
    state,
    runDetection,
    toggleDetection,
    selectAll,
    deselectAll,
    selectCategory,
    clear,
  }
}
