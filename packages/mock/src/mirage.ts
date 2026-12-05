/**
 * Harnessed mocks on top of a Mirage server, so a suite can move from Mirage to
 * harnessed one route at a time with a single source of mocking.
 *
 * ```ts
 * import { json, mirage, serialize } from '@harnessed-ts/mock/mirage'
 *
 * const api = mirage(env, server)
 * // Answers ahead of Mirage's own route for the same path.
 * await api.get('/api/users/:id').reply(({ params }) =>
 *   json(serialize(server, server.schema.find('user', params.id))),
 * )
 * ```
 *
 * Each request goes to a harnessed handler first, then to Mirage's route, and
 * only when neither matches to the mock's `onUnhandled` policy. Requests Mirage
 * serves are logged too, so `calls()` and the `toHaveBeenRequested*` matchers
 * see the whole suite whichever side answered. Handlers read and write Mirage's
 * `schema` and `db` directly, and `serialize` shapes a model as Mirage would.
 *
 * Mirage intercepts through Pretender inside the page, so this works where the
 * test shares the page's realm (Ember's runners, Testing Library, Vitest browser,
 * a story's play function). A runner that mocks at the network, such as
 * Cypress's `cy.intercept`, never sees a request Pretender caught.
 */
import type { EnvConfig } from '@harnessed-ts/core'
import type { Server } from 'miragejs'
import { mockWith } from './api-mock'
import type { ApiMock, MockOptions, UnhandledPolicy } from './api-mock'
import { globals } from './globals'
import type { MockTransport } from './transport'
import type { MockReply, RawRequest } from './types'

/** The parts of Pretender's `FakeRequest` the transport reads and answers. */
interface FakeRequest {
  method: string
  url: string
  requestHeaders: Record<string, string>
  requestBody: unknown
  respond(status: number, headers: Record<string, string>, body: string): void
  abort(): void
}

/** The parts of a Pretender instance the transport hooks. */
interface PretenderLike {
  handleRequest(request: FakeRequest): void
  _handlerFor(verb: string, url: string, request: object): unknown
}

interface SerializerRegistryLike {
  serialize(response: unknown, request: object): unknown
}

/** What a Mirage server carries at runtime that its published types leave out. */
interface MirageInternals {
  serializerOrRegistry: SerializerRegistryLike
}

function pretenderOf(server: Server): PretenderLike {
  return server.pretender as unknown as PretenderLike
}

function absolute(url: string): string {
  return new URL(url, globalThis.location?.href ?? 'http://localhost/').href
}

function toRaw(request: FakeRequest): RawRequest {
  return {
    method: request.method.toUpperCase(),
    url: absolute(request.url),
    headers: { ...request.requestHeaders },
    // shortcut: FormData and Blob bodies reach handlers as null; read them here if a suite needs them.
    body: typeof request.requestBody === 'string' ? request.requestBody : null,
    // Pretender serves fetch through its XHR polyfill, so every request is an XHR here.
    kind: 'xhr',
  }
}

function bodyText(reply: MockReply): string {
  if (reply.body === null) return ''
  // shortcut: Pretender answers with text, so a binary body is decoded as UTF-8.
  return typeof reply.body === 'string' ? reply.body : new TextDecoder().decode(reply.body)
}

/** Whether the server has a route for the request, without running it. */
function mirageHandles(server: Server, request: RawRequest): boolean {
  // shortcut: `_handlerFor` is Pretender's private lookup; it is stable across Pretender 3.
  return Boolean(pretenderOf(server)._handlerFor(request.method, request.url, {}))
}

/** The caller's policy, applied only after Mirage has had its turn. */
function afterMirage(server: Server, policy: UnhandledPolicy = 'error'): UnhandledPolicy {
  return (request, decide) => {
    if (mirageHandles(server, request)) {
      decide.passthrough()
      return
    }
    if (typeof policy === 'function') {
      policy(request, decide)
      return
    }
    if (policy === 'error') {
      decide.error()
      return
    }
    if (policy === 'warn') {
      console.warn(`harnessed: no mock or Mirage route answered ${request.method} ${request.url}`)
    }
    decide.passthrough()
  }
}

/** A transport that hands every request Pretender catches to the mock first. */
export function mirageTransport(server: Server): MockTransport {
  return {
    capabilities: { streaming: false, websockets: false, harRecord: false },
    key: () => server,
    async install(_env, dispatcher) {
      const pretender = pretenderOf(server)
      const original = pretender.handleRequest
      pretender.handleRequest = (request: FakeRequest): void => {
        dispatcher
          .dispatch(toRaw(request))
          .then(result => {
            if (result.kind === 'passthrough') original.call(pretender, request)
            // A fake XHR has no network error of its own; abort fails fetch and XHR alike.
            else if (result.kind === 'error') request.abort()
            else request.respond(result.reply.status, result.reply.headers, bodyText(result.reply))
          })
          .catch((error: unknown) => {
            // Mirage throws for a request with no route; fail the request rather than leave it hanging.
            console.error(error)
            request.abort()
          })
      }
      return {
        async dispose() {
          pretender.handleRequest = original
        },
      }
    },
  }
}

/**
 * The harnessed mock for a Mirage server. Handlers registered on it answer
 * ahead of the server's routes; anything they leave goes to Mirage, and only
 * then to `options.onUnhandled`. `resetMocks()` gives Pretender back.
 */
export function mirage<State = unknown>(
  env: EnvConfig,
  server: Server,
  options: MockOptions<State> = {},
): ApiMock<State> {
  // A later call for the same server merges into the live mock: keep the fallback it already has.
  const keepsFallback = globals().mocks.has(server) && options.onUnhandled === undefined
  return mockWith(
    env,
    mirageTransport(server),
    keepsFallback ? options : { ...options, onUnhandled: afterMirage(server, options.onUnhandled) },
  )
}

/**
 * A Mirage model or collection as the server's serializer shapes it, so a
 * harnessed handler answers with the payload Mirage's own route would.
 */
export function serialize(server: Server, value: unknown): unknown {
  const { serializerOrRegistry } = server as unknown as MirageInternals
  return serializerOrRegistry.serialize(value, { queryParams: {} })
}

export * from './index'
