import { describe, expect, it, vi } from 'vitest'
import { detectPDF, parseDetectionResponse } from './detectionService'

const responseFixture = {
  processing_status: 'success',
  page_count: 2,
  category_counts: { EMAIL: 1 },
  warnings: [],
  detections: [
    {
      id: 'pii-1',
      type: 'EMAIL',
      value: 'alex@example.test',
      page_number: 2,
      bbox: { x0: 12, y0: 18, x1: 94, y1: 30 },
      confidence: 0.94,
      source: 'REGEX',
    },
  ],
}

describe('parseDetectionResponse', () => {
  it('normalizes the backend contract and defaults selection to false', () => {
    expect(parseDetectionResponse(responseFixture)).toEqual({
      processing_status: 'success',
      page_count: 2,
      category_counts: { EMAIL: 1 },
      warnings: [],
      detections: [
        {
          id: 'pii-1',
          type: 'EMAIL',
          value: 'alex@example.test',
          pageNumber: 2,
          bboxes: [{ x0: 12, y0: 18, x1: 94, y1: 30 }],
          confidence: 0.94,
          source: 'REGEX',
          selected: false,
        },
      ],
    })
  })

  it('accepts multiple bounding boxes and camel-case page numbers', () => {
    const parsed = parseDetectionResponse({
      ...responseFixture,
      category_counts: {},
      detections: [
        {
          ...responseFixture.detections[0],
          page_number: undefined,
          pageNumber: 1,
          bbox: undefined,
          bboxes: [
            { x0: 1, y0: 2, x1: 3, y1: 4 },
            { x0: 5, y0: 6, x1: 7, y1: 8 },
          ],
        },
      ],
    })

    expect(parsed.detections[0].bboxes).toHaveLength(2)
    expect(parsed.detections[0].pageNumber).toBe(1)
  })

  it('rejects invalid boxes and duplicate IDs rather than rendering malformed regions', () => {
    expect(() =>
      parseDetectionResponse({
        ...responseFixture,
        detections: [{ ...responseFixture.detections[0], bbox: { x0: 2, y0: 2, x1: 1, y1: 1 } }],
      }),
    ).toThrow('invalid detection')
    expect(() =>
      parseDetectionResponse({
        ...responseFixture,
        detections: [responseFixture.detections[0], responseFixture.detections[0]],
      }),
    ).toThrow('duplicate detection IDs')
  })

  it('requires an explicit scan state and preserves backend warnings', () => {
    expect(() =>
      parseDetectionResponse({ detections: [], page_count: 1 }),
    ).toThrow('invalid processing status')
    const parsed = parseDetectionResponse({
      processing_status: 'partial',
      page_count: 1,
      category_counts: {},
      warnings: ['NLP model unavailable'],
      detections: [],
    })
    expect(parsed.processing_status).toBe('partial')
    expect(parsed.warnings).toEqual(['NLP model unavailable'])
  })
})

describe('detectPDF', () => {
  it('sends the original PDF as multipart data and parses actual detections', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(responseFixture), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    const file = new File(['pdf bytes'], 'original.pdf', { type: 'application/pdf' })

    const result = await detectPDF(file)

    expect(result.detections[0].value).toBe('alex@example.test')
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/pdf\/detect$/),
      expect.objectContaining({ method: 'POST' }),
    )
    const request = fetchMock.mock.calls[0][1]
    expect(request?.body).toBeInstanceOf(FormData)
    expect((request?.body as FormData).get('file')).toBe(file)
    fetchMock.mockRestore()
  })

  it('reports an absent detection route without substituting fake data', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Not Found', { status: 404 }),
    )
    const file = new File(['pdf bytes'], 'original.pdf', { type: 'application/pdf' })

    await expect(detectPDF(file)).rejects.toThrow('not available on the backend yet')
    vi.restoreAllMocks()
  })
})
