import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { handler } = require('../netlify/functions/agents.js')

const validEvent = {
  name: 'Campus showcase',
  type: 'College Fest',
  date: '2030-04-20',
  venue: 'Main auditorium',
  guests: 120,
  budget: 150000,
  duration: 6,
  requirements: 'Vegetarian options',
  schedule: [{ id: 'slot-1', title: 'Welcome', start: 600, end: 630 }],
  tasks: [{ id: 'task-1', title: 'Confirm venue', done: false }],
  budgetLines: [{ name: 'Venue', amount: 25000 }],
  risks: [],
}

const apiResponse = reports => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(reports) }] } }] }),
})

describe('Netlify Gemini review handler', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-secret')
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('rejects methods other than POST', async () => {
    const result = await handler({ httpMethod: 'GET', body: '' })

    expect(result.statusCode).toBe(405)
    expect(JSON.parse(result.body).error).toMatch(/method/i)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fails closed when the Gemini key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')

    const result = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    expect(result.statusCode).toBe(503)
    expect(JSON.parse(result.body).error).toMatch(/not configured/i)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects payloads above the request size limit', async () => {
    const result = await handler({ httpMethod: 'POST', body: 'x'.repeat(12001) })

    expect(result.statusCode).toBe(413)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects malformed JSON and invalid event fields before calling Gemini', async () => {
    const malformed = await handler({ httpMethod: 'POST', body: '{' })
    const invalid = await handler({ httpMethod: 'POST', body: JSON.stringify({ ...validEvent, guests: 0 }) })

    expect(malformed.statusCode).toBe(400)
    expect(invalid.statusCode).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends validated event data to Gemini and returns the three specialist reports', async () => {
    const reports = { mastermind: 'Schedule is sequential.', workhorse: 'Confirm the remaining quotes.', devilsAdvocate: 'Verify venue capacity.' }
    vi.mocked(fetch).mockResolvedValue(apiResponse(reports))

    const result = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    expect(result.statusCode).toBe(200)
    expect(JSON.parse(result.body)).toEqual({ mode: 'gemini', reports })
    expect(fetch).toHaveBeenCalledOnce()
    const [url, options] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toContain('models/gemini-2.5-flash:generateContent')
    expect(String(url)).toContain('key=test-secret')
    expect(JSON.parse(String(options?.body)).contents[0].parts[0].text).toContain('Campus showcase')
    expect(JSON.parse(String(options?.body)).generationConfig.responseMimeType).toBe('application/json')
  })

  it('rejects malformed or oversized Gemini report fields', async () => {
    vi.mocked(fetch).mockResolvedValue(apiResponse({ mastermind: 'ok', workhorse: 'ok', devilsAdvocate: 42 }))
    const invalidType = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    vi.mocked(fetch).mockResolvedValue(apiResponse({ mastermind: 'x'.repeat(1201), workhorse: 'ok', devilsAdvocate: 'ok' }))
    const tooLong = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not-json' }] } }] }) })
    const malformed = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    expect(invalidType.statusCode).toBe(502)
    expect(tooLong.statusCode).toBe(502)
    expect(malformed.statusCode).toBe(502)
  })

  it('handles upstream errors and network failures without leaking provider details', async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: false, json: async () => ({}) })
    const upstream = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    vi.mocked(fetch).mockRejectedValue(new Error('private network detail'))
    const network = await handler({ httpMethod: 'POST', body: JSON.stringify(validEvent) })

    expect(upstream.statusCode).toBe(502)
    expect(network.statusCode).toBe(502)
    expect(network.body).not.toContain('private network detail')
  })
})
