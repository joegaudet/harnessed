# @harnessed-ts/otel

A span recorder for tests of [OpenTelemetry](https://opentelemetry.io/) instrumentation. It is a
part of [harnessed](https://github.com/joegaudet/harnessed#readme).

Your code makes spans through `@opentelemetry/api`. With no SDK, each call is a no-op, so a test
sees nothing. The recorder registers itself as the global tracer provider and keeps each span.
Then the test reads the spans with the `should` assertions.

The recorder uses `@opentelemetry/api` only. It needs no SDK and no exporter.

```bash
npm i -D @harnessed-ts/otel @harnessed-ts/should @opentelemetry/api
```

```ts
import '@harnessed-ts/should/register' // once, in the test setup file
import { SpanKind } from '@opentelemetry/api'
import { recordSpans } from '@harnessed-ts/otel'
import type { SpanRecorder } from '@harnessed-ts/otel'

let spans: SpanRecorder
beforeEach(() => {
  spans = recordSpans()
})
afterEach(() => spans.stop())

test('checkout makes a client span with a child for the payment', async () => {
  await checkout.submit()

  await spans.tree.should.eql(['checkout.submit', '  payment.charge'])
  await spans.span('checkout.submit').should.include({ kind: SpanKind.CLIENT })
  await spans.attributes('checkout.submit').should.eql({ 'cart.items': 2 })
})
```

## Readings

Each reading is an async method, as on a harness. `@harnessed-ts/should` puts a `should` on it.
With `retryAssertions` on, a check waits for a span that the code makes later.

| Reading            | Resolves to                                                               |
| ------------------ | ------------------------------------------------------------------------- |
| `names()`          | the name of each span, in the order of their start                        |
| `tree()`           | the names, each below its parent, with two spaces for each level          |
| `spans(name?)`     | each recorded span, or each span that has the name                        |
| `span(name)`       | the only span that has the name                                           |
| `attributes(name)` | the attributes of that span                                               |
| `events(name)`     | the events of that span, each as `{ name, attributes }`                   |
| `status(name)`     | the status of that span: `{ code: SpanStatusCode.UNSET }` until it is set |
| `parent(name)`     | the name of the parent of that span, or `null`                            |

`span(name)` and the readings on it fail when no span has the name, or more than one has it.

A recorded span has these properties: `tracer` and `tracerVersion` (the arguments of
`trace.getTracer()`), `name`, `kind`, `traceId`, `spanId`, `parentSpanId`, `attributes`, `events`,
`links` (each as `{ traceId, spanId, attributes }`), `status` and `ended`.

- `span.recordException(error)` adds the event `exception` with `exception.type` and
  `exception.message`. The recorder does not keep the stack trace, so `eql` stays stable.
- A span does not change after `span.end()`.
- The trace ids and span ids count up from 1 in each recorder. All spans are sampled.
- `spans.all` is the list of the recorded spans, for a check that `should` does not have.

## Start, reset and stop

- `recordSpans(options?)` starts the recorder. Only one recorder can be active. It throws when
  another library has a global tracer provider.
- `spans.reset()` removes the recorded spans. The recorder continues to record.
- `spans.stop()` removes each global that the recorder registered, so the API is a no-op again.
  The recorder keeps its spans. Call it after each test.

A module can get its tracer one time: `const tracer = trace.getTracer(TRACER_NAME)`. Its spans
go to the recorder that is active when the span starts.

## The active context

A child span gets its parent from the active context. The recorder registers a context manager
for this. The `context` option sets how it works:

| `context`          | The active context                                                                 |
| ------------------ | ---------------------------------------------------------------------------------- |
| `'auto'` (default) | In Node, it continues across each `await` (`AsyncLocalStorage`). Else as `'stack'` |
| `'stack'`          | It is active for the synchronous part of each `context.with()` call only           |
| `false`            | No context manager. A span gets a parent only from a context that the code passes  |

A browser has no `AsyncLocalStorage`, so a browser test runner gets `'stack'`. There, a span that
starts after an `await` has no parent, unless the code passes the context to `startSpan()`. Use
`context: false` when your test registers a context manager of its own.

## Trace context on a wire

`recordSpans({ propagator: true })` also registers a W3C Trace Context propagator. Then
`propagation.inject()` writes `traceparent` and `tracestate`, and `propagation.extract()` reads
them. The propagator reads version `00` only, and ignores a header that is not valid.

```ts
const spans = recordSpans({ propagator: true })

await client.send({ type: 'order.created' })

const sent = await spans.span('order.created send')
expect(transport.lastMessage.headers.traceparent).toBe(traceparentOf(sent))
```

`traceparentOf(span)` gives the `traceparent` header of a recorded span. `w3cPropagator` is the
propagator, for a test that registers it by hand.

MIT © Joe Gaudet, Jay Seo
