import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentInfo, PDFPage } from '../types/pdf'

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000')
  .replace(/\/+$/, '')

export async function loadPDFDocument(file: File): Promise<{
  documentInfo: PDFDocumentInfo
  pdfDocument: pdfjs.PDFDocumentProxy
}> {
  const bytes = await file.arrayBuffer()
  let pdfDocument: pdfjs.PDFDocumentProxy

  try {
    const loadingTask = pdfjs.getDocument({ data: bytes.slice(0) })
    pdfDocument = await loadingTask.promise
  } catch (error) {
    if (error instanceof Error && /password/i.test(error.message)) {
      throw new Error(
        'This PDF is password-protected. Entering passwords is not supported.',
      )
    }
    throw new Error('The PDF is corrupted or unsupported.')
  }

  if (pdfDocument.numPages === 0) {
    throw new Error('The PDF contains no pages.')
  }
  if (pdfDocument.numPages > 50) {
    throw new Error('The PDF exceeds the 50-page limit.')
  }

  const pages: PDFPage[] = []
  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber)
    const viewport = page.getViewport({ scale: 1 })
    const textContent = await page.getTextContent()
    const text = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')

    pages.push({
      pageNumber,
      width: page.view[2] - page.view[0],
      height: page.view[3] - page.view[1],
      rotation: viewport.rotation,
      viewBox: [page.view[0], page.view[1], page.view[2], page.view[3]],
      text,
    })
  }

  return {
    documentInfo: {
      fileName: file.name,
      fileSize: file.size,
      pageCount: pdfDocument.numPages,
      pages,
      encrypted: false,
    },
    pdfDocument,
  }
}

export async function inspectPDFOnBackend(file: File): Promise<boolean> {
  const formData = new FormData()
  formData.append('file', file)

  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/pdf/inspect`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(15000),
    })
    return response.ok
  } catch {
    return false
  }
}
