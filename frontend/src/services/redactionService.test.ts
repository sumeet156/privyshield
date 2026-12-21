import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PDFDetection } from '../types/detection'
import { downloadPDF, getRedactedFilename, redactPDF } from './redactionService'

const selectedDetection: PDFDetection = {
  id: 'email-1',
  type: 'EMAIL',
  value: 'alex@example.test',
  pageNumber: 1,
  bboxes: [{ x0: 10, y0: 20, x1: 50, y1: 30 }],
  source: 'REGEX',
  selected: true,
}

afterEach(() => vi.restoreAllMocks())

describe('redactionService', () => {
  it('posts the original PDF and selected detections and accepts only PDF output', async () => {
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array([37, 80, 68, 70, 45, 49]), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'x-redacted-detection-count': '1',
        },
      }),
    )

    const result = await redactPDF(file, [selectedDetection])

    expect(result.blob.size).toBeGreaterThan(0)
    expect(result.redactedCount).toBe(1)
    const request = fetchMock.mock.calls[0][1]
    const body = request?.body as FormData
    expect(body.get('file')).toBe(file)
    const serialized = JSON.parse(String(body.get('selected_detections')))
    expect(serialized).toEqual([
      {
        id: 'email-1',
        type: 'EMAIL',
        value: 'alex@example.test',
        page_number: 1,
        bboxes: [{ x0: 10, y0: 20, x1: 50, y1: 30 }],
      },
    ])
    expect(body.has('detections')).toBe(false)
  })

  it('does not return success when the endpoint is missing or returns non-PDF content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Not Found', { status: 404 }))
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow('not available')

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('error', { status: 200, headers: { 'content-type': 'application/json' } }),
    )
    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow('did not return a PDF')
  })

  it.each([400, 413, 422, 500])(
    'includes a safe detail for HTTP %i responses',
    async (status) => {
      const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: 'The selected value does not match the text on page 2.',
          }),
          { status, headers: { 'content-type': 'application/json' } },
        ),
      )

      await expect(redactPDF(file, [selectedDetection])).rejects.toThrow(
        `PDF redaction failed (HTTP ${status}): The selected value does not match the text on page 2.`,
      )
    },
  )

  it('formats FastAPI validation arrays without exposing input values', async () => {
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          detail: [
            {
              loc: ['body', 'selected_detections', 0, 'page_number'],
              msg: 'Field required',
              input: 'private-document-value',
            },
          ],
        }),
        { status: 422, headers: { 'content-type': 'application/json' } },
      ),
    )

    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow(
      /^PDF redaction failed \(HTTP 422\): selected_detections\.0\.page_number: Field required$/,
    )
  })

  it.each([
    [400, 'The redaction request was rejected.'],
    [413, 'The PDF exceeds the backend upload size limit.'],
    [422, 'The redaction request could not be validated.'],
    [500, 'The backend could not complete redaction.'],
  ])('uses a status-specific fallback for empty HTTP %i responses', async (status, detail) => {
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status }))

    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow(
      `PDF redaction failed (HTTP ${status}): ${detail}`,
    )
  })

  it.each([
    ['not json', 'PDF redaction failed (HTTP 500): The backend could not complete redaction.'],
    ['', 'PDF redaction failed (HTTP 422): The redaction request could not be validated.'],
    [
      JSON.stringify({ detail: 'Traceback (most recent call last): secret data' }),
      'PDF redaction failed (HTTP 500): The backend could not complete redaction.',
    ],
  ])('uses a safe fallback for invalid, empty, or unsafe error bodies', async (body, expected) => {
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    const status = body === '' ? 422 : 500
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(body, {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    )

    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow(expected)
  })

  it('rejects invalid PDF bytes and mismatched redaction counts', async () => {
    const file = new File(['original'], 'contract.pdf', { type: 'application/pdf' })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4, 5]), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'x-redacted-detection-count': '1',
        },
      }),
    )
    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow('invalid PDF')

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array([37, 80, 68, 70, 45, 49]), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'x-redacted-detection-count': '0',
        },
      }),
    )
    await expect(redactPDF(file, [selectedDetection])).rejects.toThrow('invalid redaction count')
  })

  it('creates a predictable export filename and triggers a browser download', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pdf')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.useFakeTimers()

    expect(getRedactedFilename('contract.PDF')).toBe('contract_redacted.pdf')
    downloadPDF(new Blob(['pdf']), 'contract_redacted.pdf')

    expect(click).toHaveBeenCalledOnce()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })
})
