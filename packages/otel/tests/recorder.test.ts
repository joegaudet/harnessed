import {
  context,
  propagation,
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace,
} from '@opentelemetry/api'
import { configure, resetConfig } from '@harnessed-ts/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { recordSpans, traceparentOf } from '../src/index'
import type { ContextManager, TracerProvider } from '@opentelemetry/api'
import type { SpanRecorder } from '../src/index'

const TRACER_NAME = '@acme/checkout'

let spans: SpanRecorder | undefined

afterEach(() => {
  vi.restoreAllMocks()
  resetConfig()
  spans?.stop()
  spans = undefined
})

/** The message of the assertion error `run` rejects with. */
async function failure(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    if (error instanceof Error && error.name === 'AssertionError') return error.message
    throw error
  }
  throw new Error('expected the assertion to fail')
}

describe('what a span records', () => {
  it('records the name, kind, attributes, events, links, status and tracer of each span', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME, '1.2.3')
    const cause = tracer.startSpan('cart.load')
    cause.end()
    const span = tracer.startSpan('checkout.submit', {
      kind: SpanKind.CLIENT,
      attributes: { 'cart.items': 2 },
      links: [{ context: cause.spanContext(), attributes: { reason: 'follows' } }],
    })
    span.setAttribute('http.request.method', 'POST')
    span.setAttributes({ 'http.response.status_code': 500 })
    span.addEvent('retry', { attempt: 1 })
    span.recordException(new TypeError('no network'))
    span.setStatus({ code: SpanStatusCode.ERROR, message: 'no network' })
    span.end()

    await spans.names.should.eql(['cart.load', 'checkout.submit'])
    await spans.attributes('checkout.submit').should.eql({
      'cart.items': 2,
      'http.request.method': 'POST',
      'http.response.status_code': 500,
    })
    await spans.events('checkout.submit').should.eql([
      { name: 'retry', attributes: { attempt: 1 } },
      {
        name: 'exception',
        attributes: { 'exception.type': 'TypeError', 'exception.message': 'no network' },
      },
    ])
    await spans.status('checkout.submit').should.eql({
      code: SpanStatusCode.ERROR,
      message: 'no network',
    })
    await spans.status('cart.load').should.eql({ code: SpanStatusCode.UNSET })
    const recorded = await spans.span('checkout.submit')
    expect(recorded).toMatchObject({
      tracer: TRACER_NAME,
      tracerVersion: '1.2.3',
      kind: SpanKind.CLIENT,
      ended: true,
      parentSpanId: undefined,
      links: [
        {
          traceId: cause.spanContext().traceId,
          spanId: cause.spanContext().spanId,
          attributes: { reason: 'follows' },
        },
      ],
    })
    expect(recorded.traceId).toMatch(/^[0-9a-f]{32}$/)
    expect(recorded.spanId).toMatch(/^[0-9a-f]{16}$/)
    expect(span.spanContext()).toMatchObject({
      traceId: recorded.traceId,
      spanId: recorded.spanId,
    })
    await spans.span('cart.load').should.include({ kind: SpanKind.INTERNAL, ended: true })
  })

  it('does not change a span after it ends', async () => {
    spans = recordSpans()
    const span = trace.getTracer(TRACER_NAME).startSpan('cart.load')
    expect(span.isRecording()).toBe(true)
    span.end()
    expect(span.isRecording()).toBe(false)
    span.setAttribute('late', true).addEvent('late').updateName('other')
    await spans.span('cart.load').should.deep.include({
      name: 'cart.load',
      attributes: {},
      events: [],
    })
  })

  it('keeps a renamed span under its new name, and adds links after the start', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    const other = tracer.startSpan('other')
    const span = tracer.startSpan('GET')
    span.updateName('GET /carts/:id')
    span.addLink({ context: other.spanContext() })
    await spans.names.should.eql(['other', 'GET /carts/:id'])
    expect((await spans.span('GET /carts/:id')).links).toEqual([
      { traceId: other.spanContext().traceId, spanId: other.spanContext().spanId, attributes: {} },
    ])
  })

  it('fails a reading of one span when the name has no span or more than one', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    tracer.startSpan('a')
    tracer.startSpan('twice')
    tracer.startSpan('twice')
    await expect(spans.span('none')).rejects.toThrow(
      'SpanRecorder: no span has the name "none". The recorded spans: a, twice, twice',
    )
    await expect(spans.attributes('twice')).rejects.toThrow(
      'SpanRecorder: 2 spans have the name "twice". Use spans("twice")',
    )
    await spans.spans('twice').should.have.length(2)
    await spans.spans.should.have.length(3)
  })
})

describe('should assertions', () => {
  it('names the reading and what it read when a check fails', async () => {
    spans = recordSpans()
    trace.getTracer(TRACER_NAME).startSpan('cart.load')
    expect(await failure(() => spans!.names.should.eql(['checkout.submit']))).toBe(
      'expected SpanRecorder.names() to deep equal ["checkout.submit"], but it was ["cart.load"]',
    )
    await spans.names.should.include('cart.load')
    await spans.names.should.not.include('checkout.submit')
  })

  it('waits for a span that the code makes later, when assertions retry', async () => {
    configure({ retryAssertions: true, defaultTimeout: 1_000 })
    spans = recordSpans()
    setTimeout(() => trace.getTracer(TRACER_NAME).startSpan('checkout.submit').end(), 50)
    await spans.names.should.include('checkout.submit')
    await spans.span('checkout.submit').should.include({ ended: true })
  })
})

describe('the active context', () => {
  it('gives a child span its parent and its trace, and shows the tree', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    tracer.startActiveSpan('checkout.submit', parent => {
      tracer.startActiveSpan('cart.validate', child => {
        tracer.startSpan('rule.check').end()
        child.end()
      })
      tracer.startSpan('payment.charge').end()
      parent.end()
    })
    tracer.startSpan('cart.load', { root: true }).end()

    await spans.tree.should.eql([
      'checkout.submit',
      '  cart.validate',
      '    rule.check',
      '  payment.charge',
      'cart.load',
    ])
    await spans.parent('rule.check').should.equal('cart.validate')
    await spans.parent('checkout.submit').should.be.null()
    const [root, child, , , other] = spans.all
    expect(child!.traceId).toBe(root!.traceId)
    expect(child!.parentSpanId).toBe(root!.spanId)
    expect(other!.traceId).not.toBe(root!.traceId)
    expect(context.active()).toBe(ROOT_CONTEXT)
  })

  it('takes the parent from a context that the caller gives, and no parent for a root span', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    const parent = tracer.startSpan('parent')
    const inParent = trace.setSpan(ROOT_CONTEXT, parent)
    tracer.startSpan('child', {}, inParent)
    tracer.startSpan('root', { root: true }, inParent)
    tracer.startActiveSpan('active-child', {}, inParent, span => span.end())
    await spans.tree.should.eql(['parent', '  child', '  active-child', 'root'])
  })

  it('keeps the active span across an await in Node', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    await tracer.startActiveSpan('checkout.submit', async span => {
      await new Promise(resolve => setTimeout(resolve, 1))
      tracer.startSpan('payment.charge').end()
      span.end()
    })
    await spans.tree.should.eql(['checkout.submit', '  payment.charge'])
  })

  it('has a stack context manager for a browser: the active span is for the synchronous call', async () => {
    spans = recordSpans({ context: 'stack' })
    const tracer = trace.getTracer(TRACER_NAME)
    const bound = tracer.startActiveSpan('checkout.submit', span => {
      tracer.startSpan('cart.validate').end()
      span.end()
      return context.bind(context.active(), () => tracer.startSpan('later').end())
    })
    expect(context.active()).toBe(ROOT_CONTEXT)
    expect(() =>
      tracer.startActiveSpan('failed', () => {
        throw new Error('stop')
      }),
    ).toThrow('stop')
    expect(context.active()).toBe(ROOT_CONTEXT)
    bound()
    await spans.tree.should.eql(['checkout.submit', '  cart.validate', '  later', 'failed'])
  })

  it('uses the stack context manager where AsyncLocalStorage is not available', async () => {
    vi.spyOn(process, 'getBuiltinModule').mockReturnValue(undefined)
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    await tracer.startActiveSpan('checkout.submit', async span => {
      tracer.startSpan('cart.validate').end()
      await new Promise(resolve => setTimeout(resolve, 1))
      tracer.startSpan('payment.charge').end()
      span.end()
    })
    await spans.tree.should.eql(['checkout.submit', '  cart.validate', 'payment.charge'])
  })

  it('registers no context manager with `context: false`', async () => {
    spans = recordSpans({ context: false })
    const tracer = trace.getTracer(TRACER_NAME)
    tracer.startActiveSpan('a', span => {
      tracer.startSpan('b').end()
      span.end()
    })
    await spans.tree.should.eql(['a', 'b'])
  })
})

describe('the W3C propagator', () => {
  it('is not registered unless the test asks for it', () => {
    spans = recordSpans()
    const carrier: Record<string, string> = {}
    const span = trace.getTracer(TRACER_NAME).startSpan('send')
    propagation.inject(trace.setSpan(ROOT_CONTEXT, span), carrier)
    expect(carrier).toEqual({})
  })

  it('writes traceparent and tracestate, and reads them as a remote parent', async () => {
    spans = recordSpans({ propagator: true })
    const tracer = trace.getTracer(TRACER_NAME)
    const remote = propagation.extract(ROOT_CONTEXT, {
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
      tracestate: 'vendor=one,other=two',
    })
    expect(trace.getSpanContext(remote)).toMatchObject({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: 1,
      isRemote: true,
    })
    const span = tracer.startSpan('message.process', { kind: SpanKind.CONSUMER }, remote)
    await spans.span('message.process').should.include({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      parentSpanId: 'b7ad6b7169203331',
    })

    const carrier: Record<string, string> = {}
    propagation.inject(trace.setSpan(ROOT_CONTEXT, span), carrier)
    expect(carrier).toEqual({
      traceparent: traceparentOf(spans.all[0]!),
      tracestate: 'vendor=one,other=two',
    })
    expect(carrier.traceparent).toBe(
      `00-0af7651916cd43dd8448eb211c80319c-${span.spanContext().spanId}-01`,
    )
    expect(propagation.fields()).toEqual(['traceparent', 'tracestate'])
  })

  it('ignores a traceparent that is not valid, and writes nothing with no span', () => {
    spans = recordSpans({ propagator: true })
    for (const traceparent of [
      'not a header',
      '00-00000000000000000000000000000000-b7ad6b7169203331-01',
      '00-0af7651916cd43dd8448eb211c80319c-0000000000000000-01',
      'ff-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    ]) {
      expect(propagation.extract(ROOT_CONTEXT, { traceparent })).toBe(ROOT_CONTEXT)
    }
    expect(propagation.extract(ROOT_CONTEXT, {})).toBe(ROOT_CONTEXT)
    const carrier: Record<string, string> = {}
    propagation.inject(ROOT_CONTEXT, carrier)
    expect(carrier).toEqual({})
  })
})

describe('start, reset and stop', () => {
  it('records nothing and throws nothing before a recorder starts', () => {
    const tracer = trace.getTracer(TRACER_NAME)
    const span = tracer.startSpan('cart.load')
    expect(span.isRecording()).toBe(false)
    span.setAttribute('a', 1).addEvent('b').end()
    expect(tracer.startActiveSpan('checkout.submit', () => 'result')).toBe('result')
    const carrier: Record<string, string> = {}
    propagation.inject(trace.setSpan(ROOT_CONTEXT, span), carrier)
    expect(carrier).toEqual({})
  })

  it('removes the spans with reset(), and continues to record', async () => {
    spans = recordSpans()
    const tracer = trace.getTracer(TRACER_NAME)
    tracer.startSpan('before').end()
    spans.reset()
    await spans.names.should.eql([])
    tracer.startSpan('after').end()
    await spans.names.should.eql(['after'])
  })

  it('makes the API a no-op again with stop(), and keeps the spans that it has', async () => {
    spans = recordSpans({ propagator: true })
    const tracer = trace.getTracer(TRACER_NAME)
    const before = tracer.startSpan('before')
    spans.stop()
    spans.stop()

    expect(tracer.startSpan('after').isRecording()).toBe(false)
    expect(trace.getTracer('another').startSpan('after').isRecording()).toBe(false)
    tracer.startActiveSpan('after', () => {
      expect(context.active()).toBe(ROOT_CONTEXT)
    })
    const carrier: Record<string, string> = {}
    propagation.inject(trace.setSpan(ROOT_CONTEXT, before), carrier)
    expect(carrier).toEqual({})
    before.setAttribute('late', true)
    await spans.names.should.eql(['before'])
    await spans.attributes('before').should.eql({ late: true })
  })

  it('sends the spans of a tracer that a module keeps to the recorder of each test', async () => {
    // A module gets its tracer one time: `const tracer = trace.getTracer(TRACER_NAME)`.
    const tracer = trace.getTracer(TRACER_NAME)
    const first = recordSpans()
    tracer.startSpan('first').end()
    first.stop()
    spans = recordSpans()
    tracer.startSpan('second').end()
    await first.names.should.eql(['first'])
    await spans.names.should.eql(['second'])
  })

  it('refuses a second recorder while one records', () => {
    spans = recordSpans()
    expect(() => recordSpans()).toThrow(
      'harnessed: a span recorder is already active. Call stop() on it first.',
    )
  })

  it('refuses to start over a tracer provider of another library, and changes nothing', () => {
    const other: TracerProvider = {
      getTracer() {
        throw new Error('not in use')
      },
    }
    trace.setGlobalTracerProvider(other)
    try {
      expect(() => recordSpans({ propagator: true })).toThrow(
        'harnessed: OpenTelemetry already has a global tracer provider.',
      )
      expect(context.active()).toBe(ROOT_CONTEXT)
    } finally {
      trace.disable()
    }
    spans = recordSpans()
    spans.stop()
  })

  it('refuses to start over a context manager of another library, and removes its own provider', async () => {
    // A context manager that another library registered: the API keeps it.
    const manager: ContextManager = {
      active: () => ROOT_CONTEXT,
      with: (_active, fn, thisArg, ...args) => fn.call(thisArg, ...args),
      bind: (_active, target) => target,
      enable: () => manager,
      disable: () => manager,
    }
    context.setGlobalContextManager(manager)
    try {
      expect(() => recordSpans()).toThrow(
        'harnessed: OpenTelemetry already has a global context manager.',
      )
      expect(trace.getTracer(TRACER_NAME).startSpan('a').isRecording()).toBe(false)
      spans = recordSpans({ context: false })
      trace.getTracer(TRACER_NAME).startSpan('b').end()
      await spans.names.should.eql(['b'])
    } finally {
      spans?.stop()
      context.disable()
    }
  })
})
