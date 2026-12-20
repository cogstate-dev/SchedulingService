import { describe, expect, it, vi } from 'vitest'
import { ApiError, UnsupportedScheduleError } from './availabilityErrors'
import { createHttpAvailabilityClient } from './httpAvailabilityClient'
import type { Availability } from './types'

const availability: Availability = {
  timeZone: 'America/New_York',
  weeklyHours: [{ day: 'monday', enabled: true, start: '09:00', end: '17:00' }],
  dateSpecificHours: [{ date: '2026-12-24', start: '10:00', end: '12:00' }],
}

function problem(status: number, body: object) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

describe('HTTP availability client', () => {
  it('loads availability from GET /api/availability', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(availability))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await expect(client.loadAvailability()).resolves.toEqual(availability)

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/availability')
  })

  it('uses the base url when one is given', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(availability))
    const client = createHttpAvailabilityClient({ baseUrl: 'http://service', fetch: fetchMock })

    await client.loadAvailability()

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://service/api/availability')
  })

  it('rejects with a typed error for an unsupported schedule', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      problem(409, { type: 'urn:ctop:scheduling:unsupported-schedule', status: 409, detail: 'Manage it in Calendly.' }),
    )
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await expect(client.loadAvailability()).rejects.toBeInstanceOf(UnsupportedScheduleError)
  })

  it('rejects other failures with an ApiError carrying the status', async () => {
    const fetchMock = vi.fn().mockResolvedValue(problem(404, { status: 404, title: 'No Calendly Schedule' }))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    const error = await client.loadAvailability().catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).not.toBeInstanceOf(UnsupportedScheduleError)
    expect((error as ApiError).status).toBe(404)
  })

  it('treats a 409 of another type as an ordinary error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(problem(409, { type: 'urn:other', status: 409 }))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    const error = await client.loadAvailability().catch((e: unknown) => e)

    expect(error).not.toBeInstanceOf(UnsupportedScheduleError)
    expect(error).toBeInstanceOf(ApiError)
  })

  it('rejects with an ApiError when the failure has no problem body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Bad gateway', { status: 502 }))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await expect(client.loadAvailability()).rejects.toMatchObject({ status: 502 })
  })

  it('saves with PUT of the full availability as JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await client.saveAvailability(availability)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/availability')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual(availability)
  })

  it('rejects a failed save', async () => {
    const fetchMock = vi.fn().mockResolvedValue(problem(422, { status: 422 }))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await expect(client.saveAvailability(availability)).rejects.toMatchObject({ status: 422 })
  })

  it('gets meeting times from GET /api/availability/meeting-times', async () => {
    const times = [{ date: '2026-12-21', start: '09:00', end: '09:30' }]
    const fetchMock = vi.fn().mockResolvedValue(Response.json(times))
    const client = createHttpAvailabilityClient({ fetch: fetchMock })

    await expect(client.getMeetingTimes()).resolves.toEqual(times)

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/availability/meeting-times')
  })
})
