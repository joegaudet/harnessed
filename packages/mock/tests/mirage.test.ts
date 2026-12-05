// @vitest-environment jsdom
import { createServer, Model } from 'miragejs'
import type { Server } from 'miragejs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, resetMocks } from '../src'
import { mirage, serialize } from '../src/mirage'

const env = { driver: 'mirage-unit' }

/** Pretender's request entry point, which Mirage's published types leave out. */
interface PretenderEntry {
  handleRequest: unknown
}

function handleRequestOf(server: Server): unknown {
  return (server.pretender as unknown as PretenderEntry).handleRequest
}

function startServer(): Server {
  return createServer({
    environment: 'test',
    models: { user: Model },
    routes() {
      this.namespace = 'api'
      this.get('/users/:id', (schema, request) => schema.find('user', request.params.id)!)
      this.get('/mirage-only', () => ({ from: 'mirage' }))
    },
  })
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  return response.json()
}

function xhrGet(url: string): Promise<{ status: number; body: string }> {
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest()
    xhr.open('GET', url)
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText })
    xhr.send()
  })
}

let server: Server

beforeEach(() => {
  server = startServer()
})

afterEach(async () => {
  try {
    await resetMocks()
  } finally {
    server.shutdown()
  }
})

describe('mirage()', () => {
  it('answers with a harnessed handler ahead of the Mirage route for the same path', async () => {
    server.create('user', { id: '1', name: 'Mirage Ada' })
    const api = mirage(env, server)
    await api.get('/api/users/:id').reply(json({ user: { id: '1', name: 'Harnessed Ada' } }))

    expect(await getJson('/api/users/1')).toEqual({ user: { id: '1', name: 'Harnessed Ada' } })
  })

  it('falls through to Mirage when no harnessed handler matches, and logs the request', async () => {
    const api = mirage(env, server)
    await api.get('/api/elsewhere').reply(json({}))

    expect(await getJson('/api/mirage-only')).toEqual({ from: 'mirage' })
    expect(api.calls().map(call => call.url)).toContain('http://localhost:3000/api/mirage-only')
  })

  it('fails with harnessed’s unhandled error when neither side has a route', async () => {
    const api = mirage(env, server)
    await api.ready()

    await expect(fetch('/api/nowhere')).rejects.toThrow()
    expect(() => api.verify()).toThrow(/no mock answered GET .*\/api\/nowhere/)
  })

  it('keeps a caller’s own onUnhandled policy for requests Mirage does not handle', async () => {
    const policy = vi.fn((_request, decide: { error(): void }) => decide.error())
    const api = mirage(env, server, { onUnhandled: policy })
    await api.ready()

    expect(await getJson('/api/mirage-only')).toEqual({ from: 'mirage' })
    expect(policy).not.toHaveBeenCalled()

    await expect(fetch('/api/nowhere')).rejects.toThrow()
    expect(policy).toHaveBeenCalledTimes(1)
    expect(() => api.verify()).toThrow(/no mock answered/)
  })

  it('keeps the first call’s onUnhandled policy when mirage() is called again for the same server', async () => {
    const policy = vi.fn((_request, decide: { passthrough(): void }) => decide.passthrough())
    mirage(env, server, { onUnhandled: policy })
    const api = mirage(env, server)
    await api.ready()

    await fetch('/api/nowhere').catch(() => undefined)

    expect(policy).toHaveBeenCalledTimes(1)
  })

  it('lets a harnessed handler write to Mirage’s db, which a Mirage route then reads', async () => {
    const api = mirage(env, server)
    await api.post('/api/users').reply(({ body }) => {
      const user = server.schema.create('user', body as { id: string; name: string })
      return json(serialize(server, user), { status: 201 })
    })

    const created = await fetch('/api/users', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: '7', name: 'Grace' }),
    })
    expect(created.status).toBe(201)
    expect(await created.json()).toEqual({ user: { id: '7', name: 'Grace' } })
    expect(await getJson('/api/users/7')).toEqual({ user: { id: '7', name: 'Grace' } })
  })

  it('serializes a Mirage model the way Mirage’s own route would', async () => {
    const user = server.create('user', { id: '3', name: 'Lin' })
    expect(serialize(server, user)).toEqual(await getJson('/api/users/3'))
  })

  it('answers XMLHttpRequest as well as fetch', async () => {
    const api = mirage(env, server)
    await api.get('/api/xhr').reply(json({ via: 'harnessed' }))

    expect(await xhrGet('/api/xhr')).toEqual({ status: 200, body: '{"via":"harnessed"}' })
    expect(await xhrGet('/api/mirage-only')).toEqual({ status: 200, body: '{"from":"mirage"}' })
  })

  it('gives Pretender back its own request handling once mocks are reset', async () => {
    const original = handleRequestOf(server)
    const api = mirage(env, server)
    await api.ready()
    expect(handleRequestOf(server)).not.toBe(original)

    await resetMocks()

    expect(handleRequestOf(server)).toBe(original)
    expect(await getJson('/api/mirage-only')).toEqual({ from: 'mirage' })
  })
})
